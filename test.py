import gphoto2 as gp
from PIL import Image, ImageDraw
import io
import os

def create_default_frame(width, height):
    frame = Image.new('RGBA', (width, height), (255, 255, 255, 0))
    draw = ImageDraw.Draw(frame)
    border_width = 30
    draw.rectangle([0, 0, width, height], outline=(255, 100, 100), width=border_width)
    draw.text((width//2 - 50, height-80), "Photo Booth", fill=(255, 100, 100), font_size=30)
    return frame

try:
    camera = gp.Camera()
    camera.init()
    
    print("📸 正在拍照...")
    file_path = camera.capture(gp.GP_CAPTURE_IMAGE)
    print(f"📥 照片已捕获: {file_path.folder}/{file_path.name}")
    
    camera_file = camera.file_get(file_path.folder, file_path.name, gp.GP_FILE_TYPE_NORMAL)
    image_data = memoryview(camera_file.get_data_and_size())
    img = Image.open(io.BytesIO(image_data))
    
    camera.exit()
    
except Exception as e:
    print(f"⚠️ 相机连接失败或无相机: {e}")
    print("📷 使用示例图片...")
    img = Image.new('RGB', (640, 480), color=(200, 220, 255))
    draw = ImageDraw.Draw(img)
    draw.text((200, 220), "示例照片", fill=(100, 100, 100))

print("🖼️ 正在添加相框...")
if os.path.exists("frame.png"):
    frame = Image.open("frame.png")
else:
    print("⚠️ frame.png 不存在，使用默认相框")
    frame = create_default_frame(img.width, img.height)

if frame.size != img.size:
    frame = frame.resize(img.size)

img.paste(frame, (0, 0), frame)
img.save("output.jpg")

print("✅ 完成！输出文件: output.jpg")