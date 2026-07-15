---
name: build-react-frontend
description: Implement or modify the ProcessMap production frontend with React, TypeScript, and SVG. Use for components, hooks, event handlers, state management, API integration, canvas interactions, accessibility, frontend tests, and refactoring under frontend/, while following the project's required function block-comment convention.
---

# Build React Frontend

Implement production frontend code under `frontend/`. This directory contains the original prototype promoted to the production baseline. Reuse its components, SVG behavior, layout, interactions, and state model first, then extend them for production requirements. Use `frontend_/` only when an explicit comparison or migration task requires the preserved alternative implementation.

## Inspect before editing

1. Read repository `AGENTS.md`.
2. Inspect and extend the matching implementation in `frontend/`; do not replace an existing prototype-derived component without a concrete reason.
3. Identify the API contract, domain coordinates, UI state, and server state before coding.
4. Preserve established tooling and patterns unless they conflict with project rules.

## Comment functions

- Add a block comment immediately above every function, React component, custom Hook, callback declared as a named constant, event handler, and reusable utility.
- Prefer JSDoc-style block comments: `/** ... */`.
- State the function's purpose. Document parameters, return value, side effects, coordinate system, or invariants only when they add useful information.
- Keep comments synchronized with behavior when editing code.
- Do not replace clear names and types with verbose comments.

Use this pattern:

```tsx
/**
 * Converts a pointer position into stable diagram coordinates.
 */
function toDiagramPoint(clientX: number, clientY: number): Point {
  return transformPoint(clientX, clientY);
}

/**
 * Renders and edits the active process map canvas.
 */
export function ProcessMapCanvas({ diagram }: ProcessMapCanvasProps) {
  // Recalculate the connection path only when geometry dependencies change.
  const path = useMemo(() => calculatePath(diagram), [diagram]);

  return <svg>{/* ... */}</svg>;
}
```

## Limit line comments

- Add `//` line comments inside a function only when the logic is genuinely complex, non-obvious, algorithmic, stateful, or constrained by a browser/SVG behavior.
- Explain why the logic exists, the invariant it preserves, or the phase of a complex algorithm.
- Do not narrate obvious assignments, conditions, returns, JSX, or API calls.
- Refactor deeply nested logic into well-named functions before compensating with many comments.

## Keep React rendering pure

- Treat props, state, and context as read-only during render.
- Do not mutate existing domain objects, arrays, Sets, or Maps in state.
- Keep side effects in event handlers or focused effects, never in render.
- Use `useEffect` only to synchronize with an external system; do not use it for values derivable during render.
- Enable React Strict Mode in development unless project constraints prevent it.

## Model state deliberately

- Maintain one source of truth for each piece of state.
- Avoid redundant, duplicated, contradictory, or deeply nested state.
- Store selected IDs instead of duplicating selected objects.
- Separate server state, persistent diagram state, transient interaction state, and derived state.
- Use a reducer or dedicated state module when transitions form a complex state machine.
- Keep domain coordinates stable across zoom, pan, resize, and viewport changes.

## Structure components and SVG

- Keep components focused and compose reusable node, edge, marker, label, lane, and phase components.
- Move geometry and coordinate conversion into typed pure functions.
- Use stable domain IDs as React keys; never use array indexes for reorderable objects.
- Avoid storing derived SVG paths when they can be calculated from canonical geometry.
- Measure before adding memoization. Use `memo`, `useMemo`, or `useCallback` only when they prevent measured or clearly expensive work.

## Integrate APIs safely

- Centralize HTTP behavior in `src/api/` and keep transport DTOs separate from domain/UI types.
- Handle loading, success, empty, validation, authorization, conflict, and server-error states.
- Cancel or ignore stale requests when selection or route changes can race.
- Never expose credentials or trusted secrets in frontend code.
- Sanitize or reject untrusted content; do not inject raw SVG or HTML strings.

## Build accessible interactions

- Use semantic HTML controls around SVG where possible.
- Give interactive SVG objects accessible names, focus behavior, visible focus indicators, and keyboard equivalents.
- Do not rely on color alone to convey node type, selection, validation, or connection status.
- Preserve usable hit targets and contrast at supported zoom levels.

## Test and verify

- Unit-test geometry, coordinate conversion, reducers, validation, and other pure functions.
- Component-test important loading, empty, error, selection, keyboard, drag, resize, and connection flows.
- Add integration tests for API mapping and optimistic update/rollback behavior.
- Run the configured formatter, lint, typecheck, tests, and production build.
- Apply `../review-fullstack-quality/SKILL.md` before handoff.

## Reject these patterns

- Missing block comments above functions
- Line comments that merely translate obvious code
- Mutating React props or state
- Duplicating derivable data in state
- Using effects to synchronize internal derived state
- Mixing screen and domain coordinates without an explicit conversion
- Raw untrusted HTML or SVG injection
- Index keys for movable process-map objects
