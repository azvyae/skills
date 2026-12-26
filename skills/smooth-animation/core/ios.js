// What iOS itself plays, per interaction. Pass a row as the `spring` of smooth.js / web.js.
// Where each number comes from, and how sure it is: references/ios-interactions.md
//
// `impulse` is a starting speed in "travels per second", used when the motion begins from rest.
export const ios = {
  // Moving between pages
  push: { response: 0.3, dampingRatio: 1, impulse: 8.773 },
  pop: { response: 0.3, dampingRatio: 1, impulse: 8.773 },
  popRelease: { response: 0.3, dampingRatio: 0.85 }, // finger lifted during a swipe back
  zoomIn: { response: 0.34, dampingRatio: 1, impulse: 5.464 },
  zoomOut: { response: 0.34, dampingRatio: 0.92 },
  zoomRelease: { response: 0.4, dampingRatio: 1 }, // shape, after a drag to dismiss
  zoomChase: { response: 0.42, dampingRatio: 0.8 }, // position, chasing the source tile
  zoomCancel: { response: 0.25, dampingRatio: 1 },
  pageTurn: { response: 0.388, dampingRatio: 0.888 }, // paging scroll view, carousel

  // Presentations
  sheet: { response: 0.344, dampingRatio: 1 }, // present, dismiss, detent change, slow release
  sheetFlick: { response: 0.344, dampingRatio: 0.8 }, // released at 1008 px/s or more
  alert: { response: 0.275, dampingRatio: 1 }, // also a centered action sheet
  popoverIn: { response: 0.345, dampingRatio: 0.8 },
  popoverOut: { response: 0.373, dampingRatio: 0.85 },
  menuIn: { response: 0.32, dampingRatio: 0.8 }, // also the lift of a context menu
  menuOut: { response: 0.35, dampingRatio: 0.85 },
  contextMenu: { response: 0.3, dampingRatio: 0.8 }, // the menu beside the lifted preview
  submenuIn: { response: 0.4, dampingRatio: 0.85 },
  submenuOut: { response: 0.4, dampingRatio: 1 },
  keyboard: { response: 0.267, dampingRatio: 1 },

  // Controls
  switchTravel: { response: 0.3, dampingRatio: 1 },
  switchTracking: { response: 0.36, dampingRatio: 1 },
  switchLift: { response: 0.23, dampingRatio: 0.55 },
  switchSettle: { response: 0.5, dampingRatio: 0.7 },
  switchColorOn: { response: 0.68, dampingRatio: 1 },
  switchColorOff: { response: 0.4, dampingRatio: 1 },
  segment: { response: 0.4, dampingRatio: 0.85 },
  segmentLift: { response: 0.25, dampingRatio: 1 },
  sliderLift: { response: 0.215, dampingRatio: 0.6 },
  sliderSettle: { response: 0.5, dampingRatio: 0.7 },
  sliderRelease: { response: 0.4, dampingRatio: 1 },
  swipeRow: { response: 0.628, dampingRatio: 1 }, // swipe actions, release and full swipe

  // Scrolling past an edge. About 0.5 s and no overshoot is measured, the exact curve is not.
  bounce: { response: 0.5, dampingRatio: 1 },
};
