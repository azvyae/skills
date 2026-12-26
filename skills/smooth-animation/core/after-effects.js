// smooth-animation for After Effects. Paste as an expression on any keyframed property
// (Position, Scale, Rotation, Opacity, a slider). Use the JavaScript expression engine.
//
// Keyframe 1 is the starting value. Every later keyframe means "the target changes to this value NOW".
// The layer springs there. A keyframe placed while it is still moving keeps its speed, with no stop.
var response = 0.5;     // seconds
var dampingRatio = 1.0; // 1.0 smooth, 0.85 snappy, 0.7 bouncy

function springAt(from, to, velocity, t) {
  var w = (2 * Math.PI) / response, z = dampingRatio, x0 = from - to, c, e, wd, s;
  if (t <= 0) return [from, velocity];
  if (z >= 1) { // critically damped
    c = velocity + w * x0;
    e = Math.exp(-w * t);
    return [to + (x0 + c * t) * e, (velocity - w * c * t) * e];
  }
  wd = w * Math.sqrt(1 - z * z);
  e = Math.exp(-z * w * t);
  s = (velocity + z * w * x0) / wd;
  return [
    to + e * (x0 * Math.cos(wd * t) + s * Math.sin(wd * t)),
    e * (velocity * Math.cos(wd * t) - (x0 * wd + z * w * s) * Math.sin(wd * t)),
  ];
}

function follow(pick) {
  var x = pick(key(1).value), v = 0, i, end, state;
  for (i = 2; i <= numKeys && key(i).time <= time; i++) {
    end = i < numKeys ? Math.min(time, key(i + 1).time) : time;
    state = springAt(x, pick(key(i).value), v, end - key(i).time);
    x = state[0];
    v = state[1];
  }
  return x;
}

var result = value;
if (numKeys > 1) {
  result = typeof value === 'number'
    ? follow(function (k) { return k; })
    : value.map(function (_, axis) { return follow(function (k) { return k[axis]; }); });
}
result;
