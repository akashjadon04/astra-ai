import os
import json
import time
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
from supabase import create_client, Client

def get_astra_metrics():
    # Load environment variables
    load_dotenv()
    
    url: str = os.getenv("SUPABASE_URL")
    key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    
    if not url or not key:
        print("Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env")
        return
        
    supabase: Client = create_client(url, key)
    
    print("Fetching Astra OS Metrics...")
    print("-" * 40)
    
    # 1. Total Users
    users_response = supabase.table('zyrova_users').select('email', count='exact').execute()
    total_users = users_response.count if users_response.count is not None else len(users_response.data)
    print(f"Total Users: {total_users}")
    
    # 2. Total Chats
    chats_response = supabase.table('zyrova_chats').select('id', count='exact').execute()
    total_chats = chats_response.count if chats_response.count is not None else len(chats_response.data)
    print(f"Total Chats: {total_chats}")
    
    # 3. Active Users (Last 24 Hours)
    # Get messages from the last 24 hours
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    
    recent_messages = supabase.table('zyrova_messages').select('chat_id').gte('timestamp', yesterday).execute()
    
    active_users = set()
    if recent_messages.data:
        # Get unique chat IDs
        chat_ids = list(set([msg['chat_id'] for msg in recent_messages.data]))
        
        # We might need to chunk this if there are too many, but for now we'll do it in one or batches
        chunk_size = 100
        for i in range(0, len(chat_ids), chunk_size):
            chunk = chat_ids[i:i + chunk_size]
            chats_query = supabase.table('zyrova_chats').select('user_email').in_('id', chunk).execute()
            for chat in chats_query.data:
                active_users.add(chat['user_email'])
                
    print(f"Active Users (Last 24h): {len(active_users)}")
    
    # Optional: Active Users (Last 1 hour)
    one_hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    recent_messages_1h = supabase.table('zyrova_messages').select('chat_id').gte('timestamp', one_hour_ago).execute()
    
    active_users_1h = set()
    if recent_messages_1h.data:
        chat_ids_1h = list(set([msg['chat_id'] for msg in recent_messages_1h.data]))
        for i in range(0, len(chat_ids_1h), chunk_size):
            chunk = chat_ids_1h[i:i + chunk_size]
            chats_query = supabase.table('zyrova_chats').select('user_email').in_('id', chunk).execute()
            for chat in chats_query.data:
                active_users_1h.add(chat['user_email'])
                
    print(f"Active Users (Last 1h): {len(active_users_1h)}")
    
    # 5. Live UI Presence (Last 1 minute)
    one_minute_ago = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    presence_response = supabase.table('zyrova_presence').select('email').gte('last_seen', one_minute_ago).execute()
    live_users = len(presence_response.data) if presence_response.data else 0
    
    print("-" * 40)
    print(f"?? LIVE ON UI RIGHT NOW: {live_users} users")
    if live_users > 0:
        for user in presence_response.data:
            print(f"  - {user['email']}")
    
    print("-" * 40)
    
if __name__ == "__main__":
    get_astra_metrics()
