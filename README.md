# canopy/web-apis-observers

Subscription-based wrappers for IntersectionObserver and ResizeObserver,
providing reactive element visibility and size tracking that integrates
naturally with The Canopy Architecture.

## Modules

### Observer.Intersection

Subscribe to intersection (visibility) changes on DOM elements. Uses the
browser's IntersectionObserver API to efficiently detect when elements
enter or leave the viewport or a specified ancestor container.

```canopy
import Observer.Intersection as Intersection

subscriptions : Model -> Sub Msg
subscriptions model =
    Intersection.observe
        { id = "hero-image"
        , threshold = [ 0, 0.5, 1 ]
        , rootMargin = Intersection.noMargin
        , root = Intersection.Viewport
        , onEntry = HeroVisibilityChanged
        }
```

**Key functions:**

- `observe` -- Subscribe to intersection changes on a single element
- `observeMany` -- Observe multiple elements with the same configuration
- `onVisible` -- Simple boolean visibility detection
- `defaultConfig` -- Sensible defaults (viewport root, no margin, threshold [0])

### Observer.Resize

Subscribe to size changes on DOM elements. Uses the browser's
ResizeObserver API to detect when individual elements change size.

```canopy
import Observer.Resize as Resize

subscriptions : Model -> Sub Msg
subscriptions model =
    Resize.observe
        { id = "chart-container"
        , box = Resize.ContentBox
        , onResize = ChartContainerResized
        }
```

**Key functions:**

- `observe` -- Subscribe to size changes on a single element
- `observeMany` -- Observe multiple elements with the same box model
- `onSize` -- Simple width/height tracking (convenience wrapper)

## Element Identification

Elements are identified by DOM ID (`Html.Attributes.id`). Ensure that
observed elements have unique IDs set in your `view` function.

If an element is not yet rendered when the subscription is created, the
observer automatically waits for it to appear before starting observation.

## Installation

```json
{
    "dependencies": {
        "canopy/web-apis-observers": "1.0.0 <= v < 2.0.0"
    }
}
```

## Design Decisions

- **MutationObserver excluded**: Canopy uses a virtual DOM, so DOM mutation
  observation is not relevant for application code. Use FFI for third-party
  widget integration.
- **No built-in debounce/throttle**: Size observations can fire frequently.
  Debouncing is a general concern best handled by a separate utility.
- **ID-based lookup**: The only reliable way to correlate virtual DOM
  elements with real DOM elements in Canopy's architecture.
