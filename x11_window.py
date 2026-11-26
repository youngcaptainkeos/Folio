"""Connect Folio's in-app controls to its own X11 window."""
import ctypes as c
import os
import shutil
import subprocess
import time


def command(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=2).stdout


def find_window(title, app_id):
    if not os.environ.get("DISPLAY") or not all(shutil.which(tool) for tool in ("wmctrl", "xprop")):
        return None
    try:
        for _ in range(10):
            for line in command("wmctrl", "-lx").splitlines():
                fields = line.split(maxsplit=4)
                if len(fields) != 5:
                    continue
                window, _, window_class, _, caption = fields
                matches = window_class.lower() == app_id.lower() or window_class.lower().endswith("." + app_id.lower())
                if matches and title in caption:
                    command("xprop", "-id", window, "-f", "_MOTIF_WM_HINTS", "32c",
                            "-set", "_MOTIF_WM_HINTS", "2, 0, 0, 0, 0")
                    return window
            time.sleep(.06)
    except (OSError, subprocess.SubprocessError):
        return None
    return None


class ClientMessage(c.Structure):
    _fields_ = [("type", c.c_int), ("serial", c.c_ulong), ("send_event", c.c_int),
                ("display", c.c_void_p), ("window", c.c_ulong), ("message_type", c.c_ulong),
                ("format", c.c_int), ("data", c.c_long * 5)]


class XEvent(c.Union):
    _fields_ = [("message", ClientMessage), ("padding", c.c_long * 24)]


def xlib():
    lib = c.CDLL("libX11.so.6")
    lib.XOpenDisplay.argtypes = [c.c_char_p]
    lib.XOpenDisplay.restype = c.c_void_p
    lib.XCloseDisplay.argtypes = [c.c_void_p]
    lib.XDefaultScreen.argtypes = [c.c_void_p]
    lib.XDefaultRootWindow.argtypes = [c.c_void_p]
    lib.XDefaultRootWindow.restype = c.c_ulong
    lib.XIconifyWindow.argtypes = [c.c_void_p, c.c_ulong, c.c_int]
    lib.XInternAtom.argtypes = [c.c_void_p, c.c_char_p, c.c_int]
    lib.XInternAtom.restype = c.c_ulong
    lib.XSendEvent.argtypes = [c.c_void_p, c.c_ulong, c.c_int, c.c_long, c.POINTER(XEvent)]
    lib.XQueryPointer.argtypes = ([c.c_void_p, c.c_ulong] + [c.POINTER(c.c_ulong)] * 2
                                  + [c.POINTER(c.c_int)] * 4 + [c.POINTER(c.c_uint)])
    return lib


def handle_window(window, action):
    if action == "maximize":
        command("wmctrl", "-i", "-r", window, "-b", "toggle,maximized_vert,maximized_horz")
        return
    if action == "close":
        command("wmctrl", "-i", "-c", window)
        return
    if action not in {"minimize", "move"}:
        raise ValueError("Unknown window action.")
    lib = xlib()
    display = lib.XOpenDisplay(None)
    if not display:
        raise ValueError("Folio couldn’t reach the window manager.")
    try:
        target = int(window, 16)
        if action == "minimize":
            lib.XIconifyWindow(display, target, lib.XDefaultScreen(display))
            return
        root = lib.XDefaultRootWindow(display)
        pointer_root, child = c.c_ulong(), c.c_ulong()
        x, y, local_x, local_y = (c.c_int() for _ in range(4))
        buttons = c.c_uint()
        if not lib.XQueryPointer(display, root, c.byref(pointer_root), c.byref(child),
                                 c.byref(x), c.byref(y), c.byref(local_x), c.byref(local_y),
                                 c.byref(buttons)) or not buttons.value & (1 << 8):
            return
        event = XEvent()
        atom = lib.XInternAtom(display, b"_NET_WM_MOVERESIZE", False)
        # EWMH direction 8 starts a move using the held primary mouse button.
        event.message = ClientMessage(33, 0, False, display, target, atom, 32,
                                      (c.c_long * 5)(x.value, y.value, 8, 1, 1))
        lib.XSendEvent(display, root, False, (1 << 19) | (1 << 20), c.byref(event))
    finally:
        lib.XCloseDisplay(display)
