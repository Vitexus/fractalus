#!/usr/bin/env python3
"""
Mastodon Mandelbrot Bot
Monitors for new Mandelbrot SVG screenshots and posts them to Mastodon using toot.
"""

import os
import json
import time
import subprocess
import tempfile
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
import argparse

class MandelbrotPoster:
    def __init__(self, downloads_dir, mastodon_server):
        self.downloads_dir = Path(downloads_dir).expanduser()
        self.mastodon_server = mastodon_server
        self.posted_files = set()
        self.load_posted_files()
        
    def load_posted_files(self):
        """Load list of already posted files to avoid duplicates"""
        posted_file = Path.home() / '.mandelbrot_posted.txt'
        if posted_file.exists():
            with open(posted_file, 'r') as f:
                self.posted_files = set(line.strip() for line in f)
    
    def save_posted_file(self, filename):
        """Save filename to posted files list"""
        posted_file = Path.home() / '.mandelbrot_posted.txt'
        with open(posted_file, 'a') as f:
            f.write(f"{filename}\n")
        self.posted_files.add(filename)
    
    def convert_svg_to_png(self, svg_path):
        """Convert SVG to PNG using cairosvg or inkscape"""
        try:
            # Try cairosvg first (Python library)
            import cairosvg
            png_path = svg_path.with_suffix('.png')
            cairosvg.svg2png(url=str(svg_path), write_to=str(png_path), output_width=1200)
            return png_path
        except ImportError:
            # Fall back to inkscape command line
            try:
                png_path = svg_path.with_suffix('.png')
                subprocess.run([
                    'inkscape', '--export-type=png', 
                    '--export-width=1200', 
                    f'--export-filename={png_path}', 
                    str(svg_path)
                ], check=True, capture_output=True)
                return png_path
            except (subprocess.CalledProcessError, FileNotFoundError):
                print("Error: Neither cairosvg nor inkscape available for SVG conversion")
                return None
    
    def load_metadata(self, svg_path):
        """Load metadata JSON file if it exists"""
        metadata_path = svg_path.with_suffix('.json')
        if metadata_path.exists():
            try:
                with open(metadata_path, 'r') as f:
                    return json.load(f)
            except (json.JSONDecodeError, IOError):
                pass
        return {}
    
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
                f"🎨 Algorithmic art from the complex plane")
    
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
            print(f"✅ Posted to Mastodon: {result.stdout.strip()}")
            return True
            
        except subprocess.CalledProcessError as e:
            print(f"❌ Failed to post to Mastodon: {e.stderr}")
            return False
        except Exception as e:
            print(f"❌ Unexpected error posting to Mastodon: {e}")
            return False
    
    def process_new_screenshot(self, svg_path):
        """Process a new screenshot: convert and post to Mastodon"""
        if svg_path.name in self.posted_files:
            print(f"⏭️  Already posted: {svg_path.name}")
            return
        
        print(f"🔄 Processing new screenshot: {svg_path.name}")
        
        # Load metadata
        metadata = self.load_metadata(svg_path)
        
        # Convert SVG to PNG
        png_path = self.convert_svg_to_png(svg_path)
        if not png_path:
            print(f"❌ Failed to convert {svg_path}")
            return
        
        try:
            # Post to Mastodon
            if self.post_to_mastodon(png_path, metadata):
                self.save_posted_file(svg_path.name)
                print(f"✅ Successfully posted {svg_path.name}")
            else:
                print(f"❌ Failed to post {svg_path.name}")
        
        finally:
            # Clean up PNG file
            if png_path.exists():
                png_path.unlink()
    
    def scan_existing_files(self):
        """Scan for existing Mandelbrot SVG files that haven't been posted"""
        print(f"🔍 Scanning {self.downloads_dir} for existing screenshots...")
        
        for svg_file in self.downloads_dir.glob("mandelbrot-*.svg"):
            if svg_file.name not in self.posted_files:
                print(f"📁 Found unposted file: {svg_file.name}")
                self.process_new_screenshot(svg_file)
                time.sleep(2)  # Rate limit posts

class ScreenshotHandler(FileSystemEventHandler):
    def __init__(self, poster):
        self.poster = poster
    
    def on_created(self, event):
        if not event.is_directory and event.src_path.endswith('.svg'):
            svg_path = Path(event.src_path)
            if svg_path.name.startswith('mandelbrot-'):
                # Wait a moment for file to be fully written
                time.sleep(1)
                self.poster.process_new_screenshot(svg_path)

def setup_toot(server):
    """Setup toot authentication if not already configured"""
    try:
        # Check if already logged in to this instance
        result = subprocess.run(['toot', 'whoami'], capture_output=True, text=True)
        if server in result.stdout:
            print(f"✅ Already authenticated with {server}")
            return True
    except subprocess.CalledProcessError:
        pass
    
    print(f"🔗 Please authenticate with {server}")
    print("Run the following command to set up authentication:")
    print(f"toot login --instance {server}")
    return False

def main():
    parser = argparse.ArgumentParser(description='Mandelbrot Mastodon Bot')
    parser.add_argument('--downloads', default='~/Downloads', 
                       help='Downloads directory to monitor (default: ~/Downloads)')
    parser.add_argument('--server', default='jeansolpartre.com',
                       help='Mastodon server (default: jeansolpartre.com)')
    parser.add_argument('--scan-only', action='store_true',
                       help='Only scan existing files, don\'t monitor for new ones')
    
    args = parser.parse_args()
    
    # Check if toot is installed
    try:
        subprocess.run(['toot', '--version'], capture_output=True, check=True)
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("❌ toot is not installed. Install it with: pip install toot")
        return 1
    
    # Setup authentication
    if not setup_toot(args.server):
        return 1
    
    # Create poster
    poster = MandelbrotPoster(args.downloads, args.server)
    
    # Process existing files
    poster.scan_existing_files()
    
    if args.scan_only:
        print("✅ Scan complete")
        return 0
    
    # Set up file monitoring
    print(f"👁️  Monitoring {poster.downloads_dir} for new Mandelbrot screenshots...")
    print("Press Ctrl+C to stop")
    
    event_handler = ScreenshotHandler(poster)
    observer = Observer()
    observer.schedule(event_handler, str(poster.downloads_dir), recursive=False)
    observer.start()
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
        print("\n👋 Stopping Mandelbrot bot")
    
    observer.join()
    return 0

if __name__ == '__main__':
    exit(main())