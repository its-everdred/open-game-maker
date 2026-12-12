#define _POSIX_C_SOURCE 200809L

#include "input.h"

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <unistd.h>

void ogm_evdev_open(ogm_input_t *input, const char *path) {
  input->fd = open(path, O_RDONLY | O_NONBLOCK | O_CLOEXEC);
  if (input->fd < 0)
    fprintf(stderr, "evdev: %s: %s\n", path, strerror(errno));
  else
    input->device = path;
}

void ogm_evdev_poll(ogm_input_t *input) {
  if (input->fd < 0)
    return;

  for (size_t i = 0; i < 4 * OGM_INPUT_QUEUE; i++) {
    char *event = (char *)&input->partial;
    ssize_t n = read(input->fd, event + input->partial_bytes,
                     sizeof(input->partial) - input->partial_bytes);
    if (n < 0 && errno == EINTR)
      continue;
    if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK))
      break;
    if (n <= 0) {
      if (n < 0)
        fprintf(stderr, "evdev: %s: %s\n", input->device, strerror(errno));
      close(input->fd);
      input->fd = -1;
      input->device = NULL;
      break;
    }
    input->partial_bytes += (size_t)n;
    if (input->partial_bytes == sizeof(input->partial)) {
      const struct input_event *key = &input->partial;
      if (key->type == EV_KEY && (key->value == 0 || key->value == 1))
        ogm_input_push(input, key->code, key->value);
      input->partial_bytes = 0;
    }
  }
}
