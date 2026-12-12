cmake_minimum_required(VERSION 3.25)

set(FIXTURES "${CMAKE_CURRENT_LIST_DIR}/fixtures")
file(MAKE_DIRECTORY "${SCRATCH}")

function(run_runtime expected_exit)
  execute_process(
    COMMAND "${CMAKE_COMMAND}" -E env --unset=OGM_MEM_KB --unset=OGM_EPOCH_MS ${RUNTIME_ENV}
      ${EMULATOR} "${RUNTIME}" ${ARGN}
    WORKING_DIRECTORY "${SCRATCH}"
    TIMEOUT 25
    RESULT_VARIABLE status OUTPUT_VARIABLE output ERROR_VARIABLE error)
  if(NOT "${status}" STREQUAL "${expected_exit}")
    message(FATAL_ERROR "Expected exit ${expected_exit}, got ${status}\nstdout:\n${output}\nstderr:\n${error}")
  endif()
  set(OUTPUT "${output}" PARENT_SCOPE)
  set(ERROR "${error}" PARENT_SCOPE)
endfunction()

function(make_replay name path)
  execute_process(COMMAND ${EMULATOR} "${MAKE_REPLAY}" "${FIXTURES}/${name}" "${path}"
    RESULT_VARIABLE status)
  if(NOT "${status}" STREQUAL "0")
    message(FATAL_ERROR "Could not stage replay ${name} (exit ${status})")
  endif()
endfunction()

function(require_match text pattern)
  if(NOT "${text}" MATCHES "${pattern}")
    message(FATAL_ERROR "Expected /${pattern}/ in:\n${text}")
  endif()
endfunction()

function(require_state tick expected)
  require_match("${OUTPUT}" "(^|\n)state [{][^\n]+[}](\n|$)")
  string(REGEX MATCH "state ([{][^\n]+[}])" line "${OUTPUT}")
  set(json "${CMAKE_MATCH_1}")
  string(JSON ended GET "${json}" tick)
  string(JSON state GET "${json}" state)
  string(JSON fingerprint GET "${json}" fingerprint)
  if(NOT "${ended}" STREQUAL "${tick}")
    message(FATAL_ERROR "Expected state tick ${tick}, got ${ended}")
  endif()
  if(NOT "${state}" STREQUAL "${expected}")
    message(FATAL_ERROR "Expected state ${expected}, got ${state}")
  endif()
  string(LENGTH "${fingerprint}" len)
  if(NOT len EQUAL 64 OR NOT fingerprint MATCHES "^[a-f0-9]+$")
    message(FATAL_ERROR "Invalid state fingerprint ${fingerprint}")
  endif()
  set(FINGERPRINT "${fingerprint}" PARENT_SCOPE)
endfunction()
