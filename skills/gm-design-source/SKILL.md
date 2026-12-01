---
name: gm-design-source
description: Use for design and UI work that creates or implements a Claude Design, including reusable components.
---

# Design from source

Design the requested UI in Claude Design, extending the approved design and its shared components. Use a Claude Design tool that can create or edit the design. If creation or editing is unavailable, record that prerequisite and continue only independent work; do not substitute a screenshot for the design source. Preserve the existing product's approved layout and flow. For game creator requests, follow `gm-prototype` for the current fidelity rung and `gm-image-mock` for visual options; a mock is a reference, not implementation source.

Export the complete design source before implementation, and export again after every later change to the Claude Design, in the same turn: the exported folder always matches the newest design revision (Kevin, 2026-11-29: "always export claude design updates to the prototype folder"). A design change that exists only on the canvas is not done. Put it in `prototypes/<name>/` in core or `games/<slug>/design/<name>/` in open-games, with all supporting assets and licence notes needed to inspect and run it. For a large existing artifact, use `design-import` if available. Otherwise, use an authenticated Claude CLI session with the design MCP to write the complete artifact directly to a workspace file without returning it inline; verify its type, size and SHA-256 before reading it in bounded chunks. This imports an existing design, not a creation tool. Record the source and revision alongside the export. Do not commit secrets, restricted assets, or download links. If the export or its rights are unavailable, record what is missing and do not pretend a screenshot is source code.

Implementation workers, including Codex, start from the exported code in their workspace and the shared component library, not a screenshot reconstruction. Adapt the source to the production framework and existing contracts while retaining the approved design. Reuse existing components and tokens; put new reusable components in the shared library with a preview entry. Follow the library's own conventions and keep game-specific styles separate from the app's design system.

For each review, record the artifact and revision, reviewer, and whether the review is **blocking** or **asynchronous/non-blocking**, with the decision or outstanding feedback. Use the ticket's explicit stop rule to determine blocking reviews; do not turn every review into an approval gate. Carry feedback forward on the same ticket. Verify the implemented screens against the design using `gm-verify` where applicable; visual evidence supplements the exported source, it does not replace it.
