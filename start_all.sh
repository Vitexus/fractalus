#!/bin/bash
# Start all Mandelbrot services

echo "🌀 Starting Mandelbrot WebGL Renderer with Mastodon Integration"

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo "❌ Virtual environment not found. Run ./setup.sh first."
    exit 1
fi

# Activate virtual environment
source venv/bin/activate

# Check authentication
if ! toot whoami &> /dev/null; then
    echo "⚠️  Not authenticated with Mastodon"
    echo "Run: toot login --instance jeansolpartre.com"
    echo "Then run this script again."
    exit 1
fi

echo "✅ Mastodon authentication verified"

# Start HTTP server for the WebGL renderer (port 8000)
echo "🌐 Starting WebGL renderer server on http://localhost:8000"
python3 -m http.server 8000 &
HTTP_PID=$!

# Start Web API server for direct publishing (port 8001)
echo "📡 Starting Mastodon Web API on http://localhost:8001"
python web_api.py &
API_PID=$!

# Start file monitoring bot
echo "👁️  Starting file monitoring bot"
python mastodon_bot.py &
BOT_PID=$!

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping all services..."
    kill $HTTP_PID 2>/dev/null
    kill $API_PID 2>/dev/null  
    kill $BOT_PID 2>/dev/null
    echo "👋 All services stopped"
    exit 0
}

# Set up trap to cleanup on Ctrl+C
trap cleanup SIGINT

echo ""
echo "🚀 All services started!"
echo "📱 WebGL Renderer: http://localhost:8000"
echo "🔗 Web API: http://localhost:8001"
echo "🤖 File monitoring bot: Running"
echo ""
echo "💡 Usage:"
echo "• Open http://localhost:8000 in your browser"
echo "• Click 'Publish to Mastodon' for instant posting"
echo "• Auto-screenshots will also be posted via file monitoring"
echo ""
echo "Press Ctrl+C to stop all services"

# Wait for all background processes
wait