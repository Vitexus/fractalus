#!/bin/bash
# Setup script for Mandelbrot Mastodon Bot

echo "🌀 Setting up Mandelbrot Mastodon Bot"

# Check if Python 3 is available
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is required but not found. Please install Python 3."
    exit 1
fi

echo "✅ Python 3 found"

# Create virtual environment
echo "📦 Creating virtual environment..."
python3 -m venv venv
source venv/bin/activate

# Install Python dependencies
echo "📦 Installing Python dependencies..."
pip install --upgrade pip
pip install toot cairosvg watchdog flask flask-cors pillow

# Make scripts executable
chmod +x mastodon_bot.py web_api.py

echo ""
echo "🔧 Setup complete! Now you need to authenticate with Mastodon:"
echo ""
echo "1. Activate the virtual environment:"
echo "   source venv/bin/activate"
echo ""
echo "2. Authenticate with your Mastodon server:"
echo "   toot login --instance jeansolpartre.com"
echo ""
echo "3. Follow the prompts to authorize the application"
echo ""
echo "4. Start the web API server (for direct publishing from browser):"
echo "   python web_api.py"
echo ""
echo "5. In another terminal, start the file monitoring bot:"
echo "   python mastodon_bot.py"
echo ""
echo "Optional: Install system dependencies for better SVG conversion:"
echo "   sudo apt install inkscape  # On Ubuntu/Debian"
echo "   brew install inkscape      # On macOS"
echo ""
echo "The bot will:"
echo "• Monitor ~/Downloads for new mandelbrot-*.svg files"
echo "• Convert SVG to PNG automatically"  
echo "• Post to Mastodon with coordinates and fractal parameters"
echo "• Include hashtags: #Mandelbrot #Fractals #GenerativeArt #Mathematics"
echo ""
echo "The web API will:"
echo "• Allow direct publishing from the browser with the 'Publish to Mastodon' button"
echo "• Run on http://localhost:8001"
echo "• Handle image conversion and posting automatically"
echo ""
echo "🚀 Ready to share your fractals with the world!"