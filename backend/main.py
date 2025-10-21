from fastapi import FastAPI, UploadFile, File, HTTPException, BackgroundTasks, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import os
import uuid
import json
from strands import Agent, tool
from strands.models import BedrockModel
from clients import (
    BedrockClient,
    BedrockTwelveLabsClient,
    BedrockOpensearchClient,
    OpenSearchClient,
    TwelveLabsClient
)
from video_routes import router as video_router
from s3_utils import add_presigned_urls_to_results

import time

app = FastAPI(title="Video Search API")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize clients
bedrock_client = BedrockClient()
if os.getenv('Bedrock_TL') == "True":
    twelvelabs_client = BedrockTwelveLabsClient()
    opensearch_client = BedrockOpensearchClient()  # Temporarily commented out
else:
    twelvelabs_client = TwelveLabsClient()
    opensearch_client = OpenSearchClient()

# Include video routes (will use the opensearch_client directly)
app.include_router(video_router)

# Models
class SearchRequest(BaseModel):
    query: str
    top_k: Optional[int] = 10
    mode: Optional[str] = "video_search"  # "video_search" or "chat"

class QuestionRequest(BaseModel):
    question: str

class ProcessVideoRequest(BaseModel):
    video_url: str

class SearchResponse(BaseModel):
    results: List[dict]
    total: int

class AnswerResponse(BaseModel):
    answer: str
    clips: List[dict]

class VideoClip(BaseModel):
    video_id: str
    video_path: str
    presigned_url: Optional[str] = None
    timestamp_start: float
    timestamp_end: float
    clip_text: str
    score: float

class ClipsResponse(BaseModel):
    clips: List[VideoClip]
    total: int
    query: str
    message: Optional[str] = None  # Textual response for chat mode

# In-memory job tracking (use Redis/DB in production)
processing_jobs = {}

def process_video_embeddings(video_id: str, video_path: str):
    """Background task to process video embeddings"""
    start_time = time.time()
    try:
        processing_jobs[video_id] = {"status": "processing", "progress": 0}
        
        # print(f"Using encoded URL: {encoded_url}")
        print(f"Using URL: {video_path}")
        
        # Generate embeddings via TwelveLabs
        embeddings = twelvelabs_client.generate_video_embeddings(video_path)
        
        if not embeddings:
            processing_jobs[video_id] = {"status": "failed", "error": "No embeddings generated"}
            return
        
        # Index each clip embedding
        indexed = 0
        for emb in embeddings:
            opensearch_client.index_clip(
                video_id=video_id,
                video_path=video_path,
                timestamp_start=emb['start_offset_sec'],
                timestamp_end=emb['end_offset_sec'],
                embedding_scope=emb['embedding_scope'],
                embedding=emb['embedding'],
                clip_text=f"Clip at {emb['start_offset_sec']:.1f}s"
            )
            indexed += 1
            processing_jobs[video_id]["progress"] = int((indexed / len(embeddings)) * 100)
        
        print(f"FINISHED: Indexed {indexed} video embeddings")
        end_time = time.time()
        print(f"Time taken to index video embeddings: {end_time - start_time} seconds")

        processing_jobs[video_id] = {
            "status": "completed",
            "clips_indexed": indexed,
            "progress": 100
        }
        
    except Exception as e:
        processing_jobs[video_id] = {
            "status": "failed",
            "error": str(e)
        }

@app.get("/")
async def root():
    return {"message": "Video Search API with TwelveLabs + Bedrock"}

@app.post("/process-video")
async def process_video(background_tasks: BackgroundTasks, request: ProcessVideoRequest):
    """Upload and process video"""
    try:
        # Saved video on S3
        video_id = str(uuid.uuid4())
        video_path = request.video_url
        
        # Start background processing
        background_tasks.add_task(process_video_embeddings, video_id, video_path)
        
        processing_jobs[video_id] = {"status": "queued", "progress": 0}
        
        return {
            "video_id": video_id,
            "status": "queued",
            "message": "Video uploaded, processing started in background"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/video-status/{video_id}")
async def get_video_status(video_id: str):
    """Get the processing status of a video"""
    if video_id not in processing_jobs:
        raise HTTPException(status_code=404, detail="Video ID not found")
    
    return processing_jobs[video_id]

@tool
def hybrid_search_tool(query: str, top_k: int = 10) -> str:
    """
    Search for video clips using hybrid search combining TwelveLabs embeddings and text matching.
    This tool performs actual database search and returns real results.
    
    Args:
        query (str): The search query text describing what to find in videos
        top_k (int): Number of top results to return (default: 10, max: 100)
    
    Returns:
        str: JSON string with structure:
        {
            "clips": [
                {
                    "video_id": str,
                    "video_path": str,
                    "presigned_url": str or null,
                    "timestamp_start": float,
                    "timestamp_end": float,
                    "clip_text": str,
                    "score": float
                }
            ],
            "total": int,
            "query": str
        }
    
    Note: Returns empty clips array if no results found. Always returns valid JSON.
    """
    print(f"[TOOL CALL] hybrid_search_tool(query='{query}', top_k={top_k})")
    try:
        # Generate query embedding via TwelveLabs
        query_embedding = twelvelabs_client.generate_text_embedding(query)
        
        if not query_embedding:
            return json.dumps({"clips": [], "total": 0, "query": query})
        
        # Search in local OpenSearch using hybrid search
        results = opensearch_client.hybrid_search(
            query_embedding,
            query,
            top_k=top_k
        )
        
        # Add presigned URLs for private S3 buckets
        results = add_presigned_urls_to_results(results, expiration=3600)
        
        # Convert results to the expected format
        clips = [
            {
                "video_id": result['video_id'],
                "video_path": result['video_path'],
                "presigned_url": result.get('presigned_url'),
                "timestamp_start": result['timestamp_start'],
                "timestamp_end": result['timestamp_end'],
                "clip_text": result.get('clip_text', ''),
                "score": result.get('score', 0.0)
            }
            for result in results
        ]
        
        result = {"clips": clips, "total": len(clips), "query": query}
        print(f"[TOOL RESULT] Found {len(clips)} clips for query: '{query}'")
        return json.dumps(result)
    
    except Exception as e:
        error_result = {"error": str(e), "clips": [], "total": 0, "query": query}
        print(f"[TOOL ERROR] {str(e)}")
        return json.dumps(error_result)


@app.post("/invocations", response_model=ClipsResponse)
async def hybrid_search(request: SearchRequest):
    """
    Search for video clips using strands agent with hybrid-search functionality.
    Combines TwelveLabs embeddings and text matching via OpenSearch.
    Supports two modes:
    - video_search: Returns only video clips
    - chat: Returns only conversational textual response without video search
    Uses structured output to ensure response matches ClipsResponse schema.
    """
    try:
        # Initialize Bedrock model for the agent with structured output
        bedrock_model = BedrockModel(
            model_id="openai.gpt-oss-120b-1:0",
            region_name=os.getenv('AWS_REGION', 'us-west-2')
        )

        print("Mode:", request.mode)
        
        # Different handling based on mode
        if request.mode == "chat":
            # Chat mode: Generate plain text response
            system_prompt = """You are a helpful video library assistant that provides conversational responses.

Rules:
1. Provide helpful, conversational responses about video-related queries
2. Answer questions naturally and be friendly
3. Keep responses concise (2-4 sentences)
4. Provide guidance about using the video library when appropriate
5. Be informative and helpful like a human assistant

Respond directly to the user's query in a natural, conversational way."""
            
            # Create agent without tools for text generation
            agent = Agent(
                model=bedrock_model,
                tools=[],
                system_prompt=system_prompt
            )
            
            # Get plain text response
            text_response = agent(request.query)
            
            # Wrap in ClipsResponse format
            return ClipsResponse(
                clips=[],
                total=0,
                query=request.query,
                message=str(text_response)
            )
        # Video search mode - Direct search without agent
        # Call hybrid_search_tool directly
        result_json = hybrid_search_tool(request.query, request.top_k)
        result_data = json.loads(result_json)
        
        # Convert results to ClipsResponse format
        clips = [
            VideoClip(
                video_id=clip['video_id'],
                video_path=clip['video_path'],
                presigned_url=clip.get('presigned_url'),
                timestamp_start=clip['timestamp_start'],
                timestamp_end=clip['timestamp_end'],
                clip_text=clip.get('clip_text', ''),
                score=clip.get('score', 0.0)
            )
            for clip in result_data.get('clips', [])
        ]
        
        print(f"Direct search returned {len(clips)} clips for query: '{request.query}' in {request.mode} mode")
        
        return ClipsResponse(
            clips=clips,
            total=result_data.get('total', len(clips)),
            query=result_data.get('query', request.query),
            message=None
        )
        
        # # COMMENTED OUT: Agent-based video search (kept for reference)
        # system_prompt = """You are a video search assistant that MUST follow these strict rules:
        # 
        # 1. ALWAYS call the hybrid_search_tool (user's query, top_k) function
        # 2. NEVER generate fake or example data - only return actual search results from the tool
        # 3. The tool returns a JSON string - parse it and use the exact data provided
        # 4. Return results in ClipsResponse format with these fields:
        #    - clips: List of VideoClip objects from the tool results
        #    - total: Total number of clips found
        #    - query: The original search query
        # 5. If the tool returns empty results, return an empty clips list with total=0
        # 6. Do NOT add explanations, reasoning, or additional text - only return the structured data
        # 
        # Your only job is to call the tool and format its results correctly."""
        # 
        # # Create agent with hybrid search tool
        # agent = Agent(
        #     model=bedrock_model,
        #     tools=[hybrid_search_tool],
        #     system_prompt=system_prompt
        # )
        # 
        # # User prompt for video search
        # agent_prompt = f"""Call hybrid_search_tool with:
        # - query: "{request.query}"
        # - top_k: {request.top_k}
        # 
        # Return the results in ClipsResponse format."""
        # 
        # response = agent.structured_output(ClipsResponse, agent_prompt)
        # 
        # # Log the response for debugging
        # print(f"Agent returned {len(response.clips)} clips for query: '{request.query}' in {request.mode} mode")
        # 
        # # Validate response structure
        # if not isinstance(response, ClipsResponse):
        #     raise ValueError(f"Agent returned invalid type: {type(response)}")
        # 
        # # Ensure query field matches the request
        # if response.query != request.query:
        #     response.query = request.query
        # 
        # # With structured output, response is already a ClipsResponse object
        # return response
    
    except Exception as e:
        print(f"Error in hybrid search: {e}")
        # Fallback: call the tool directly and construct response
        try:
            result_json = hybrid_search_tool(request.query, request.top_k)
            result_data = json.loads(result_json)
            
            clips = [
                VideoClip(
                    video_id=clip['video_id'],
                    video_path=clip['video_path'],
                    presigned_url=clip.get('presigned_url'),
                    timestamp_start=clip['timestamp_start'],
                    timestamp_end=clip['timestamp_end'],
                    clip_text=clip.get('clip_text', ''),
                    score=clip.get('score', 0.0)
                )
                for clip in result_data.get('clips', [])
            ]
            
            # Generate fallback message for chat mode
            fallback_message = None
            if request.mode == "chat":
                # In chat mode, return text-only response without video search
                return ClipsResponse(
                    clips=[],
                    total=0,
                    query=request.query,
                    message=f"I'm here to help! To search for videos, please switch to Video Search mode. In chat mode, I can answer questions and provide guidance about using the video library."
                )
            else:
                if len(clips) > 0:
                    fallback_message = f"I found {len(clips)} video clip{'s' if len(clips) != 1 else ''} matching your search for '{request.query}'."
                else:
                    fallback_message = f"I couldn't find any videos matching '{request.query}'. Try using different keywords or more general terms."
            
            return ClipsResponse(
                clips=clips,
                total=result_data.get('total', len(clips)),
                query=result_data.get('query', request.query),
                message=fallback_message
            )
        except Exception as fallback_error:
            print(f"Fallback error: {fallback_error}")
            raise HTTPException(status_code=500, detail=str(e))

@app.get("/ping")
async def health_check():
    """Health check endpoint"""
    opensearch_ok = opensearch_client.client.ping()
    
    # Test TwelveLabs connection
    try:
        twelvelabs_client.generate_text_embedding("test")
        twelvelabs_ok = True
    except:
        twelvelabs_ok = False
    
    return {
        "status": "healthy" if (opensearch_ok and twelvelabs_ok) else "degraded",
        "opensearch": opensearch_ok,
        "twelvelabs": twelvelabs_ok,
        "bedrock": "configured"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
