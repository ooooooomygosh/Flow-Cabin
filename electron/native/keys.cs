// The same as keys.c for Windows, compiled by PowerShell when it is needed (electron/shell/keys.ts). Windows tells this window that
// a keyboard has done something. What it was would have to be asked for with a second call (GetRawInputData), and that call is never
// made: so it knows how many and not which. Every press is two messages, down and up, and the first of them counts. Only C# 5.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public class CabinKeys : NativeWindow {
  [StructLayout(LayoutKind.Sequential)] struct Device { public ushort Page, Usage; public uint Flags; public IntPtr Window; }
  [DllImport("user32.dll", SetLastError = true)] static extern bool RegisterRawInputDevices(Device[] devices, uint count, uint size);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  const int WM_INPUT = 0xFF, MESSAGES_ONLY = -3, LEFT_BUTTON = 1, QUICK = 15, SLOW = 60, CALM = 10000;
  const uint ALSO_IN_BACKGROUND = 0x100;
  static CabinKeys self; // held here, or it would be collected
  readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
  readonly Stopwatch clock = Stopwatch.StartNew(); long moved = -CALM, pressed; bool up, held;

  CabinKeys() {
    CreateParams p = new CreateParams(); p.Parent = new IntPtr(MESSAGES_ONLY); CreateHandle(p);
    Device[] keyboard = { new Device { Page = 1, Usage = 6, Flags = ALSO_IN_BACKGROUND, Window = Handle } };
    if (!RegisterRawInputDevices(keyboard, 1, (uint)Marshal.SizeOf(typeof(Device)))) throw new InvalidOperationException("raw input " + Marshal.GetLastWin32Error());
    GetAsyncKeyState(LEFT_BUTTON); timer.Interval = QUICK; timer.Tick += Look; timer.Start();
  }
  protected override void WndProc(ref Message m) {
    if (m.Msg == WM_INPUT) {
      long now = clock.ElapsedMilliseconds; if (now - moved > 600) up = false; // after a pause the next one is a press, whatever was lost before
      moved = now; if (!up) Say("k"); up = !up;
    }
    base.WndProc(ref m);
  }
  /** The mouse would send a message for every step it moves, so its left button is looked at instead. */
  void Look(object sender, EventArgs e) {
    short s = GetAsyncKeyState(LEFT_BUTTON); bool down = s < 0; if (!held && (down || (s & 1) != 0)) Say("c"); held = down;
    int pace = clock.ElapsedMilliseconds - pressed < CALM ? QUICK : SLOW; if (timer.Interval != pace) timer.Interval = pace;
  }
  void Say(string what) { pressed = clock.ElapsedMilliseconds; try { Console.Out.WriteLine(what + " 1"); } catch (Exception) { Environment.Exit(0); } }

  public static void Run(int parent) {
    Thread watch = new Thread(delegate() { try { Process.GetProcessById(parent).WaitForExit(); } catch (Exception) { } Environment.Exit(0); });
    watch.IsBackground = true; watch.Start();
    self = new CabinKeys(); Console.Out.WriteLine("ready"); Application.Run(); GC.KeepAlive(self);
  }
}
