import ctypes
from ctypes import wintypes
from PIL import Image, ImageOps

user32 = ctypes.windll.user32
gdi32 = ctypes.windll.gdi32

class BitmapInfo(ctypes.Structure):
    _fields_ = [("size", wintypes.DWORD), ("width", wintypes.LONG), ("height", wintypes.LONG), ("planes", wintypes.WORD), ("bitCount", wintypes.WORD), ("compression", wintypes.DWORD), ("sizeImage", wintypes.DWORD), ("xPelsPerMeter", wintypes.LONG), ("yPelsPerMeter", wintypes.LONG), ("clrUsed", wintypes.DWORD), ("clrImportant", wintypes.DWORD)]

def capture_window(hwnd, width, height):
    window_dc = user32.GetWindowDC(hwnd)
    memory_dc = gdi32.CreateCompatibleDC(window_dc)
    bitmap = gdi32.CreateCompatibleBitmap(window_dc, width, height)
    old_object = gdi32.SelectObject(memory_dc, bitmap)
    try:
        if not user32.PrintWindow(hwnd, memory_dc, 2):
            raise RuntimeError("PrintWindow failed")
        info = BitmapInfo()
        info.size = ctypes.sizeof(BitmapInfo)
        info.width = width
        info.height = -height
        info.planes = 1
        info.bitCount = 32
        info.compression = 0
        stride = width * 4
        buffer = ctypes.create_string_buffer(stride * height)
        if not gdi32.GetDIBits(memory_dc, bitmap, 0, height, buffer, ctypes.byref(info), 0):
            raise RuntimeError("GetDIBits failed")
        return Image.frombuffer("RGB", (width, height), buffer, "raw", "BGRX", 0, 1)
    finally:
        gdi32.SelectObject(memory_dc, old_object)
        gdi32.DeleteObject(bitmap)
        gdi32.DeleteDC(memory_dc)
        user32.ReleaseDC(hwnd, window_dc)
