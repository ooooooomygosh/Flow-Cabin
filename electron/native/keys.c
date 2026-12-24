// Tells the animals on the desktop that somebody types or clicks (electron/shell/keys.ts). The window server keeps running
// counters that every program may read without a permission. They say how many, never which key, and nothing else is read here.
// One line for each change, "k 3" or "c 1", after a first line "ready". It ends when stdin closes or its parent is gone.
#include <ApplicationServices/ApplicationServices.h>
#include <poll.h>
#include <stdio.h>
#include <time.h>
#include <unistd.h>

enum { QUICK = 14, SLOW = 60, CALM = 10000 }; // milliseconds: between two looks, the same when nothing goes on, and when that begins (`pace` in keys.ts)

static uint32_t count(CGEventType t) { return CGEventSourceCounterForEventType(kCGEventSourceStateCombinedSessionState, t); }
static uint64_t now(void) { return clock_gettime_nsec_np(CLOCK_UPTIME_RAW) / 1000000; } // stands still while the computer sleeps
/** What was added since the last look. A leap means that the counters started over, and that is nobody's typing. */
static uint32_t since(uint32_t *was, uint32_t is) { uint32_t n = is - *was; *was = is; return n < 200 ? n : 0; }

int main(void) {
  const pid_t parent = getppid(); struct pollfd in = { STDIN_FILENO, POLLIN, 0 }; char line[64];
  uint32_t keys = count(kCGEventKeyDown), clicks = count(kCGEventLeftMouseDown); uint64_t last = now();
  if (write(STDOUT_FILENO, "ready\n", 6) != 6) return 1;
  for (;;) {
    if (poll(&in, 1, now() - last < CALM ? QUICK : SLOW) > 0 && read(STDIN_FILENO, line, sizeof line) <= 0) return 0;
    if (getppid() != parent) return 0;
    const uint32_t k = since(&keys, count(kCGEventKeyDown)), c = since(&clicks, count(kCGEventLeftMouseDown)); if (!k && !c) continue;
    int n = 0; last = now();
    if (k) n += snprintf(line + n, sizeof line - n, "k %u\n", k);
    if (c) n += snprintf(line + n, sizeof line - n, "c %u\n", c);
    if (write(STDOUT_FILENO, line, n) != n) return 0; // nobody listens any more
  }
}
