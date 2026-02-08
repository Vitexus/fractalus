#!/usr/bin/env python3
"""
Mastodon Web API Server
Provides a web API for publishing Mandelbrot screenshots directly to Mastodon from the browser.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import base64
import io
import tempfile
import subprocess
import json
import os
from PIL import Image

app = Flask(__name__)
CORS(app)  # Allow cross-origin requests from the browser

class MastodonPublisher:
    def __init__(self, mastodon_server='jeansolpartre.com'):
        self.mastodon_server = mastodon_server
    
    def format_coordinates(self, metadata):
        """Format coordinates and parameters for the post"""
        if not metadata:
            return "🌀 Exploring the infinite depths of the Mandelbrot set"
        
        center_x = metadata.get('centerX', 0)
        center_y = metadata.get('centerY', 0)
        zoom = metadata.get('zoom', 1)
        iterations = metadata.get('maxIterations', 100)
        
        # Format coordinates nicely
        coord_str = f"({center_x:.6f}, {center_y:.6f})"
        if abs(center_x) < 0.001 and abs(center_y) < 0.001:
            coord_str = "origin"
        
        zoom_desc = "close-up" if zoom > 100 else "wide view" if zoom < 10 else "detailed view"
        
        return (f"🌀 Mandelbrot Set at {coord_str}\n"
                f"🔍 Zoom: {zoom:.1f}x ({zoom_desc})\n"
                f"🎯 Iterations: {iterations}\n"
                f"🎨 Fresh from the WebGL renderer!")
    
    def post_to_mastodon(self, image_path, metadata):
        """Post image to Mastodon using toot"""
        try:
            # Create the post content
            content = self.format_coordinates(metadata)
            
            # Add hashtags
            hashtags = ["#Mandelbrot", "#Fractals", "#GenerativeArt", "#Mathematics", "#ComplexPlane", "#WebGL"]
            content += f"\n\n{' '.join(hashtags)}"
            
            # Post using toot
            cmd = [
                'toot', 'post',
                '--media', str(image_path),
                '--instance', self.mastodon_server,
                content
            ]
            
            result = subprocess.run(cmd, capture_output=True, text=True, check=True)
            return True, result.stdout.strip()
            
        except subprocess.CalledProcessError as e:
            return False, f"toot command failed: {e.stderr}"
        except Exception as e:
            return False, f"Unexpected error: {str(e)}"

publisher = MastodonPublisher()

@app.route('/publish', methods=['POST'])
def publish_screenshot():
    try:
        data = request.get_json()
        
        if not data or 'image' not in data:
            return jsonify({'error': 'Missing image data'}), 400
        
        # Decode base64 image
        try:
            image_data = base64.b64decode(data['image'])
        except Exception as e:
            return jsonify({'error': f'Invalid base64 image data: {str(e)}'}), 400
        
        # Create temporary file
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp_file:
            tmp_file.write(image_data)
            tmp_path = tmp_file.name
        
        try:
            # Validate image
            with Image.open(tmp_path) as img:
                img.verify()
            
            # Post to Mastodon
            metadata = data.get('metadata', {})
            success, message = publisher.post_to_mastodon(tmp_path, metadata)
            
            if success:
                return jsonify({
                    'success': True,
                    'message': message
                })
            else:
                return jsonify({
                    'success': False,
                    'error': message
                }), 500
                
        finally:
            # Clean up temporary file
            try:
                os.unlink(tmp_path)
            except:
                pass
    
    except Exception as e:
        return jsonify({'error': f'Server error: {str(e)}'}), 500

@app.route('/status', methods=['GET'])
def status():
    """Check if the server is running and toot is configured"""
    try:
        # Check toot authentication
        result = subprocess.run(['toot', 'whoami'], capture_output=True, text=True)
        if result.returncode == 0:
            return jsonify({
                'status': 'ok',
                'authenticated': True,
                'user': result.stdout.strip()
            })
        else:
            return jsonify({
                'status': 'ok',
                'authenticated': False,
                'error': 'Not authenticated with Mastodon'
            })
    except FileNotFoundError:
        return jsonify({
            'status': 'error',
            'error': 'toot command not found'
        }), 500

@app.route('/', methods=['GET'])
def home():
    return jsonify({
        'service': 'Mandelbrot Mastodon Web API',
        'version': '1.0',
        'endpoints': {
            'POST /publish': 'Publish screenshot to Mastodon',
            'GET /status': 'Check authentication status'
        }
    })

if __name__ == '__main__':
    print("🚀 Starting Mandelbrot Mastodon Web API server...")
    print("📡 Server will run on http://localhost:8001")
    print("🔗 Make sure you're authenticated with: toot whoami")
    print("🌐 The WebGL renderer should be running on http://localhost:8000")
    print("")
    
    # Check authentication on startup
    try:
        result = subprocess.run(['toot', 'whoami'], capture_output=True, text=True)
        if result.returncode == 0:
            print(f"✅ Authenticated as: {result.stdout.strip()}")
        else:
            print("⚠️  Not authenticated with Mastodon")
            print("   Run: toot login --instance jeansolpartre.com")
    except FileNotFoundError:
        print("❌ toot not found. Install with: pip install toot")
    
    print("")
    app.run(host='localhost', port=8001, debug=False)