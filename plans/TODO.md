# canopy/web-apis-observers — TODO

## Status: Mostly Complete (v1.0.0)

Intersection and Resize observers with effect modules. Missing MutationObserver.

---

## Critical: Missing Module

- [ ] **Implement `Observer.Mutation`** — MutationObserver API:
  - [ ] `MutationConfig` — childList, attributes, characterData, subtree, attributeFilter, etc.
  - [ ] `MutationRecord` — type, target, addedNodes, removedNodes, previousSibling, nextSibling, attributeName, oldValue
  - [ ] `observe : MutationConfig -> String -> (List MutationRecord -> msg) -> Sub msg`
  - [ ] Effect module for lifecycle management

---

## Features to Add

- [ ] `Observer.Performance` — PerformanceObserver (or integrate with canopy/performance)
- [ ] `Observer.ReportingObserver` — For deprecations and interventions
- [ ] Intersection observer v2 features (trackVisibility, delay)
- [ ] Resize observer box option (content-box, border-box, device-pixel-content-box)

---

## Test Improvements

- [ ] Good coverage — add tests for MutationObserver once implemented
