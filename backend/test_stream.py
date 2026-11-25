import httpx
import sys

def run():
    with httpx.stream('POST', 'http://localhost:8000/v1/chat/stream', json={'mode': 'cowork', 'messages': [{'role': 'user', 'content': 'Write a simple HTML page'}], 'user_id': 'mk074377@gmail.com'}, timeout=150.0) as r:
        print("Status:", r.status_code)
        for chunk in r.iter_text():
            sys.stdout.write(chunk)
            sys.stdout.flush()

if __name__ == "__main__":
    run()
