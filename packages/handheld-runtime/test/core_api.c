#include <stdio.h>
#include <string.h>

#include "ogm.h"
#include "quickjs.h"

typedef struct {
  ogm_rt_t *rt;
  unsigned calls;
  bool failed;
} test_state_t;

static int register_binding(ogm_rt_t *rt) {
  JSContext *ctx = ogm_rt_ctx(rt);
  JSValue global = JS_GetGlobalObject(ctx);
  JSValue api = JS_GetPropertyStr(ctx, global, "ogm");
  JS_FreeValue(ctx, global);
  if (JS_IsException(api))
    return -1;
  int status = JS_SetPropertyStr(ctx, api, "testBinding", JS_NewInt32(ctx, 40));
  JS_FreeValue(ctx, api);
  return status;
}

static void first_hook(void *user, uint32_t tick) {
  test_state_t *test = user;
  JSContext *ctx = ogm_rt_ctx(test->rt);
  JSValue global = JS_GetGlobalObject(ctx);
  JSValue result = JS_GetPropertyStr(ctx, global, "result");
  int32_t value = 0;
  if (JS_ToInt32(ctx, &value, result) < 0 || value != 42 || tick != 1 ||
      test->calls != 0)
    test->failed = true;
  JS_FreeValue(ctx, result);
  JS_FreeValue(ctx, global);
  test->calls++;
}

static void second_hook(void *user, uint32_t tick) {
  test_state_t *test = user;
  if (tick != 1 || test->calls != 1)
    test->failed = true;
  test->calls++;
}

static int compile_large_regexp(ogm_rt_t *rt) {
  JSContext *ctx = ogm_rt_ctx(rt);
  JSRuntime *js = JS_GetRuntime(ctx);
  JSValue global = JS_GetGlobalObject(ctx);
  JSValue regexp = JS_GetPropertyStr(ctx, global, "RegExp");
  JS_FreeValue(ctx, global);
  if (JS_IsException(regexp))
    return -1;

  char source[8192];
  memset(source, 'a', sizeof(source));
  JSValue pattern = JS_NewStringLen(ctx, source, sizeof(source));
  if (JS_IsException(pattern)) {
    JS_FreeValue(ctx, regexp);
    return -1;
  }

  // Leave enough heap for the error object but less than the pattern's
  // compiled regexp bytecode needs. Derive the limit for each architecture.
  JSMemoryUsage usage;
  JS_ComputeMemoryUsage(js, &usage);
  JS_SetMemoryLimit(js, (size_t)usage.malloc_size + 4096);
  JSValue result = JS_CallConstructor(ctx, regexp, 1, &pattern);
  JS_SetMemoryLimit(js, 0);
  JS_FreeValue(ctx, pattern);
  JS_FreeValue(ctx, regexp);
  if (JS_IsException(result))
    return -1;
  JS_FreeValue(ctx, result);
  return 0;
}

static bool reports_regexp_compile_oom(void) {
  ogm_rt_t *rt = ogm_rt_new(NULL);
  if (!rt)
    return false;
  ogm_rt_add_module(rt, compile_large_regexp);
  int status = ogm_run_tick(rt, 0);
  ogm_rt_free(rt);
  return status == OGM_OOM;
}

int main(int argc, char **argv) {
  if (argc != 2)
    return 1;
  ogm_rt_t *rt = ogm_rt_new(NULL);
  if (!rt)
    return 1;
  test_state_t test = {.rt = rt};
  ogm_rt_add_module(rt, register_binding);
  ogm_rt_on_tick(rt, first_hook, &test);
  ogm_rt_on_tick(rt, second_hook, &test);
  ogm_rt_set_pad(rt, 1);
  int status = ogm_rt_eval_bundle(rt, argv[1]);
  if (!status)
    status = ogm_run_tick(rt, 1);
  ogm_rt_free(rt);
  if (status || test.failed || test.calls != 2) {
    fputs("core-api: binding, pad, or post-microtask tick hooks failed\n",
          stderr);
    return 1;
  }
  if (!reports_regexp_compile_oom()) {
    fputs("core-api: regexp compilation heap exhaustion did not report OOM\n",
          stderr);
    return 1;
  }
  return 0;
}
