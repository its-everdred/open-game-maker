#define _POSIX_C_SOURCE 200809L

#include "input.h"
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static void check(bool ok, const char *message) {
  if (!ok) {
    fprintf(stderr, "%s\n", message);
    exit(1);
  }
}

int main(void) {
  int fd[2];
  check(pipe(fd) == 0, "open pipe");
  char path[64];
  snprintf(path, sizeof(path), "/proc/self/fd/%d", fd[0]);
  ogm_input_t input;
  check(ogm_input_open(&input, path, NULL) == 0 && input.fd >= 0, "open input");
  const struct input_event events[] = {
      {.type = EV_KEY, .code = 57, .value = 1},
      {.type = EV_SYN, .code = SYN_REPORT},
      {.type = EV_KEY, .code = 57, .value = 2},
      {.type = EV_KEY, .code = 57, .value = 0},
  };
  check(write(fd[1], events, sizeof(events)) == sizeof(events), "write events");
  check(ogm_input_tick(&input, 0) == 0, "poll events");
  int32_t pairs[2 * OGM_INPUT_QUEUE];
  const int32_t expected[] = {57, 1, 57, 0};
  check(ogm_input_peek(&input, pairs) == 2 &&
            !memcmp(pairs, expected, sizeof(expected)),
        "expected press and release only");
  ogm_input_clear(&input);
  check(!ogm_input_peek(&input, pairs), "queue drained");
  ogm_input_close(&input);
  close(fd[0]);
  close(fd[1]);
  return 0;
}
