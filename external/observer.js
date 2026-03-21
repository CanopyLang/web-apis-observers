// Canopy Observer FFI — IntersectionObserver and ResizeObserver management
//
// Imported in Observer.Intersection and Observer.Resize modules via:
//   foreign import javascript "external/observer.js" as ObserverFFI


// ============================================================================
// INTERSECTION OBSERVER
// ============================================================================


// Pool of IntersectionObservers keyed by serialized config.
// Each entry: { observer, callbacks: Map<elementId, callback>, config }
var _Observer_intersectionPool = {};

// Counter for unique handle IDs
var _Observer_nextHandleId = 0;

// Map of active intersection handles: handleId -> { poolKey, elementId, cleanup }
var _Observer_intersectionHandles = {};


/**
 * Serialize intersection config into a pool key.
 */
function _Observer_intersectionKey(rootId, rootMargin, thresholds) {
	return (rootId || 'viewport') + '|' + rootMargin + '|' + thresholds.join(',');
}


/**
 * Start observing an element for intersection changes.
 * Returns a Task that succeeds with an opaque handle value.
 *
 * @canopy-type String -> String -> String -> List Float -> (Json.Decode.Value -> a) -> Task Never Json.Decode.Value
 * @name observeIntersection
 */
var observeIntersection = F5(function(elementId, rootId, rootMargin, thresholds, sendToSelf) {
	return _Scheduler_binding(function(callback) {
		var thresholdArray = _List_toArray(thresholds);
		var poolKey = _Observer_intersectionKey(rootId, rootMargin, thresholdArray);
		var handleId = _Observer_nextHandleId++;

		function startObserving(element) {
			// Get or create the pooled observer
			if (!_Observer_intersectionPool[poolKey]) {
				var options = {
					threshold: thresholdArray
				};

				if (rootMargin !== '0px 0px 0px 0px') {
					options.rootMargin = rootMargin;
				}

				if (rootId !== '') {
					var rootEl = document.getElementById(rootId);
					if (rootEl) {
						options.root = rootEl;
					}
				}

				var observerCallbacks = {};

				var observer = new IntersectionObserver(function(entries) {
					for (var i = 0; i < entries.length; i++) {
						var entry = entries[i];
						var entryId = entry.target.id;
						if (observerCallbacks[entryId]) {
							_Scheduler_rawSpawn(observerCallbacks[entryId](entry));
						}
					}
				}, options);

				_Observer_intersectionPool[poolKey] = {
					observer: observer,
					callbacks: observerCallbacks,
					refCount: 0
				};
			}

			var pool = _Observer_intersectionPool[poolKey];

			pool.callbacks[elementId] = function(jsEntry) {
				var canopyEntry = {
					id: elementId,
					isIntersecting: jsEntry.isIntersecting,
					intersectionRatio: jsEntry.intersectionRatio,
					boundingClientRect: _Observer_rectToCanopy(jsEntry.boundingClientRect),
					intersectionRect: _Observer_rectToCanopy(jsEntry.intersectionRect),
					rootBounds: jsEntry.rootBounds ? _Observer_rectToCanopy(jsEntry.rootBounds) : null,
					time: jsEntry.time
				};

				return sendToSelf(_Json_wrap({ $: 'Intersection', a: canopyEntry }));
			};

			pool.observer.observe(element);
			pool.refCount++;

			_Observer_intersectionHandles[handleId] = {
				poolKey: poolKey,
				elementId: elementId,
				cleanup: function() {
					if (pool.callbacks[elementId]) {
						delete pool.callbacks[elementId];
						pool.observer.unobserve(element);
						pool.refCount--;

						if (pool.refCount <= 0) {
							pool.observer.disconnect();
							delete _Observer_intersectionPool[poolKey];
						}
					}
				}
			};
		}

		var element = document.getElementById(elementId);
		if (element) {
			startObserving(element);
		} else {
			// Wait for the element to appear using MutationObserver
			var mutObs = new MutationObserver(function(mutations, obs) {
				var el = document.getElementById(elementId);
				if (el) {
					obs.disconnect();
					startObserving(el);
				}
			});
			mutObs.observe(document.body || document.documentElement, {
				childList: true,
				subtree: true
			});

			// Store cleanup for the mutation observer too
			var origCleanup = function() {};
			_Observer_intersectionHandles[handleId] = {
				poolKey: poolKey,
				elementId: elementId,
				cleanup: function() {
					mutObs.disconnect();
					origCleanup();
				}
			};

			// Update origCleanup when element is found
			var oldStartObserving = startObserving;
			startObserving = function(el) {
				oldStartObserving(el);
				var handle = _Observer_intersectionHandles[handleId];
				var innerCleanup = handle.cleanup;
				handle.cleanup = function() {
					mutObs.disconnect();
					innerCleanup();
				};
			};
		}

		callback(_Scheduler_succeed(handleId));
	});
});


/**
 * Stop observing an intersection handle.
 *
 * @canopy-type Json.Decode.Value -> Task Never ()
 * @name unobserveIntersection
 */
var unobserveIntersection = function(handleId) {
	return _Scheduler_binding(function(callback) {
		var handle = _Observer_intersectionHandles[handleId];
		if (handle) {
			handle.cleanup();
			delete _Observer_intersectionHandles[handleId];
		}
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
};


// ============================================================================
// RESIZE OBSERVER
// ============================================================================


// Pool of ResizeObservers keyed by box model.
// Each entry: { observer, callbacks: Map<elementId, callback> }
var _Observer_resizePool = {};

// Map of active resize handles: handleId -> { boxModel, elementId, cleanup }
var _Observer_resizeHandles = {};


/**
 * Start observing an element for size changes.
 * Returns a Task that succeeds with an opaque handle value.
 *
 * @canopy-type String -> String -> (Json.Decode.Value -> a) -> Task Never Json.Decode.Value
 * @name observeResize
 */
var observeResize = F3(function(elementId, boxModel, sendToSelf) {
	return _Scheduler_binding(function(callback) {
		var handleId = _Observer_nextHandleId++;

		function startObserving(element) {
			if (!_Observer_resizePool[boxModel]) {
				var resizeCallbacks = {};

				var observer = new ResizeObserver(function(entries) {
					for (var i = 0; i < entries.length; i++) {
						var entry = entries[i];
						var entryId = entry.target.id;
						if (resizeCallbacks[entryId]) {
							_Scheduler_rawSpawn(resizeCallbacks[entryId](entry));
						}
					}
				});

				_Observer_resizePool[boxModel] = {
					observer: observer,
					callbacks: resizeCallbacks,
					refCount: 0
				};
			}

			var pool = _Observer_resizePool[boxModel];

			pool.callbacks[elementId] = function(jsEntry) {
				var contentBoxSize = _Observer_boxSizeToCanopy(jsEntry.contentBoxSize);
				var borderBoxSize = _Observer_boxSizeToCanopy(jsEntry.borderBoxSize);

				var devicePixelContentBoxSize = null;
				try {
					if (jsEntry.devicePixelContentBoxSize && jsEntry.devicePixelContentBoxSize.length > 0) {
						devicePixelContentBoxSize = _Observer_boxSizeToCanopy(jsEntry.devicePixelContentBoxSize);
					}
				} catch (e) {
					// Not supported, leave as null
				}

				var canopyEntry = {
					id: elementId,
					contentBoxSize: contentBoxSize,
					borderBoxSize: borderBoxSize,
					devicePixelContentBoxSize: devicePixelContentBoxSize,
					contentRect: _Observer_rectToCanopy(jsEntry.contentRect)
				};

				return sendToSelf(_Json_wrap({ $: 'Resize', a: canopyEntry }));
			};

			var observeOptions = {};
			if (boxModel === 'border-box') {
				observeOptions.box = 'border-box';
			} else if (boxModel === 'device-pixel-content-box') {
				observeOptions.box = 'device-pixel-content-box';
			} else {
				observeOptions.box = 'content-box';
			}

			pool.observer.observe(element, observeOptions);
			pool.refCount++;

			_Observer_resizeHandles[handleId] = {
				boxModel: boxModel,
				elementId: elementId,
				cleanup: function() {
					if (pool.callbacks[elementId]) {
						delete pool.callbacks[elementId];
						pool.observer.unobserve(element);
						pool.refCount--;

						if (pool.refCount <= 0) {
							pool.observer.disconnect();
							delete _Observer_resizePool[boxModel];
						}
					}
				}
			};
		}

		var element = document.getElementById(elementId);
		if (element) {
			startObserving(element);
		} else {
			var mutObs = new MutationObserver(function(mutations, obs) {
				var el = document.getElementById(elementId);
				if (el) {
					obs.disconnect();
					startObserving(el);
				}
			});
			mutObs.observe(document.body || document.documentElement, {
				childList: true,
				subtree: true
			});

			_Observer_resizeHandles[handleId] = {
				boxModel: boxModel,
				elementId: elementId,
				cleanup: function() {
					mutObs.disconnect();
				}
			};

			var oldStartObserving = startObserving;
			startObserving = function(el) {
				oldStartObserving(el);
				var handle = _Observer_resizeHandles[handleId];
				var innerCleanup = handle.cleanup;
				handle.cleanup = function() {
					mutObs.disconnect();
					innerCleanup();
				};
			};
		}

		callback(_Scheduler_succeed(handleId));
	});
});


/**
 * Stop observing a resize handle.
 *
 * @canopy-type Json.Decode.Value -> Task Never ()
 * @name unobserveResize
 */
var unobserveResize = function(handleId) {
	return _Scheduler_binding(function(callback) {
		var handle = _Observer_resizeHandles[handleId];
		if (handle) {
			handle.cleanup();
			delete _Observer_resizeHandles[handleId];
		}
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
};


// ============================================================================
// SHARED HELPERS
// ============================================================================


/**
 * Convert a DOMRectReadOnly to a Canopy Rect record.
 */
function _Observer_rectToCanopy(domRect) {
	return {
		x: domRect.x || 0,
		y: domRect.y || 0,
		width: domRect.width || 0,
		height: domRect.height || 0,
		top: domRect.top || 0,
		right: domRect.right || 0,
		bottom: domRect.bottom || 0,
		left: domRect.left || 0
	};
}


/**
 * Convert a ResizeObserverSize array to a Canopy BoxSize record.
 * The browser returns an array but it typically has one entry.
 */
function _Observer_boxSizeToCanopy(sizeArray) {
	if (Array.isArray(sizeArray) && sizeArray.length > 0) {
		return {
			inlineSize: sizeArray[0].inlineSize || 0,
			blockSize: sizeArray[0].blockSize || 0
		};
	}
	return { inlineSize: 0, blockSize: 0 };
}


// ============================================================================
// MUTATION OBSERVER
// ============================================================================


// Map of active mutation observers keyed by element ID.
// Each entry: { observer, callback, cleanup }
var _Observer_mutationObservers = {};

// Map of active mutation handles: handleId -> { elementId, cleanup }
var _Observer_mutationHandles = {};


/**
 * Encode a single MutationRecord into a Canopy-compatible plain object.
 */
function _Observer_encodeMutationRecord(record) {
	var type = record.type;

	if (type === 'childList') {
		return {
			mutationType: {
				type: 'childList',
				addedCount: record.addedNodes ? record.addedNodes.length : 0,
				removedCount: record.removedNodes ? record.removedNodes.length : 0
			},
			targetId: record.target && record.target.id ? record.target.id : ''
		};
	}

	if (type === 'attributes') {
		return {
			mutationType: {
				type: 'attributes',
				attributeName: record.attributeName || '',
				oldValue: record.oldValue !== undefined && record.oldValue !== null ? record.oldValue : null
			},
			targetId: record.target && record.target.id ? record.target.id : ''
		};
	}

	// characterData
	return {
		mutationType: {
			type: 'characterData',
			oldValue: record.oldValue !== undefined && record.oldValue !== null ? record.oldValue : null
		},
		targetId: record.target && record.target.id ? record.target.id : ''
	};
}


/**
 * Start observing an element for DOM mutations.
 * Returns a Task that succeeds with an opaque handle value.
 *
 * @canopy-type String -> Json.Decode.Value -> (Json.Decode.Value -> a) -> Task Never Json.Decode.Value
 * @name observeMutation
 */
var observeMutation = F3(function(elementId, configValue, sendToSelf) {
	return _Scheduler_binding(function(callback) {
		var handleId = _Observer_nextHandleId++;
		var config = _Json_unwrap(configValue);

		var observerConfig = {
			childList: config.childList === true,
			attributes: config.attributes === true,
			characterData: config.characterData === true,
			subtree: config.subtree === true,
			attributeOldValue: config.attributeOldValue === true,
			characterDataOldValue: config.characterDataOldValue === true
		};

		function startObserving(element) {
			var observer = new MutationObserver(function(mutationsList) {
				var encoded = [];
				for (var i = 0; i < mutationsList.length; i++) {
					encoded.push(_Observer_encodeMutationRecord(mutationsList[i]));
				}

				_Scheduler_rawSpawn(
					sendToSelf(_Json_wrap({ $: 'Mutation', a: encoded }))
				);
			});

			observer.observe(element, observerConfig);

			_Observer_mutationObservers[elementId] = observer;

			_Observer_mutationHandles[handleId] = {
				elementId: elementId,
				cleanup: function() {
					var obs = _Observer_mutationObservers[elementId];
					if (obs) {
						obs.disconnect();
						delete _Observer_mutationObservers[elementId];
					}
				}
			};
		}

		var element = document.getElementById(elementId);
		if (element) {
			startObserving(element);
		} else {
			// Wait for the element to appear using a temporary MutationObserver
			var waitObs = new MutationObserver(function(mutations, obs) {
				var el = document.getElementById(elementId);
				if (el) {
					obs.disconnect();
					startObserving(el);
				}
			});
			waitObs.observe(document.body || document.documentElement, {
				childList: true,
				subtree: true
			});

			_Observer_mutationHandles[handleId] = {
				elementId: elementId,
				cleanup: function() {
					waitObs.disconnect();
					var obs = _Observer_mutationObservers[elementId];
					if (obs) {
						obs.disconnect();
						delete _Observer_mutationObservers[elementId];
					}
				}
			};
		}

		callback(_Scheduler_succeed(handleId));
	});
});


/**
 * Stop observing mutations on a handle.
 *
 * @canopy-type Json.Decode.Value -> Task Never ()
 * @name unobserveMutation
 */
var unobserveMutation = function(handleId) {
	return _Scheduler_binding(function(callback) {
		var handle = _Observer_mutationHandles[handleId];
		if (handle) {
			handle.cleanup();
			delete _Observer_mutationHandles[handleId];
		}
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
};


/**
 * Decode a self-message event value using a decoder.
 *
 * @canopy-type Json.Decode.Decoder msg -> Json.Decode.Value -> Maybe msg
 * @name decodeSelfMsg
 */
var decodeSelfMsg = F2(function(decoder, value) {
	var result = _Json_runHelp(decoder, value);
	return _Result_isOk(result) ? _Maybe_Just(result.a) : _Maybe_Nothing;
});
