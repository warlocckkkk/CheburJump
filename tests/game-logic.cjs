// Запуск из корня репозитория: node tests/game-logic.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const nodes = new Map();
  const part = { getBoundingClientRect: () => ({ left: 10, right: 20, top: 10, bottom: 20 }) };
  function element() {
    return {
      dataset: {}, style: {},
      querySelectorAll: () => [part],
      setAttribute() {}, addEventListener() {}, append() {},
      remove() { this.removed = true; },
      replaceChildren() {}, focus() {},
      offsetWidth: 20, clientWidth: 600,
      getBoundingClientRect: () => ({ left: 0, right: 5, top: 0, bottom: 5 }),
    };
  }
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  }
  get("#game-status").parentElement = element();
  const context = vm.createContext({
    document: { querySelector: get, createElement: element, addEventListener() {} },
    window: { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {} },
  });
  for (const file of ["config.js", "state.js", "physics.js", "ui.js", "script.js"]) {
    const source = fs.readFileSync(path.join(__dirname, "..", file), "utf8")
      .replace(/^import .*;$/gm, "").replace(/^export /gm, "");
    vm.runInContext(source, context);
  }
  return (code) => vm.runInContext(code, context);
}

const run = setup();
run('activeObstacles.length = 0');
const rect = (left, right, top, bottom) =>
  `({getBoundingClientRect:()=>({left:${left},right:${right},top:${top},bottom:${bottom}})})`;
assert.equal(run(`isTouchingCharacter(${rect(15,25,15,25)})`), true);
assert.equal(run(`isTouchingCharacter(${rect(20,30,10,20)})`), true);
assert.equal(run(`isTouchingCharacter(${rect(21,30,10,20)})`), false);
assert.equal(run(`isTouchingCharacter(${rect(10,20,21,30)})`), false);
run(`activeObstacles.push({element:${rect(15,25,15,25)},passed:false,collisionHandled:false})`);
assert.equal(run("hasCollision()"), true);
assert.equal(run("hasCollision()"), false);
run("activeObstacles.length = 0");
run(`activeObstacles.push({element:${rect(20,30,0,5)},passed:false})`);
run("updateScore()");
assert.equal(run("state.score"), 0);
run(`activeObstacles[0].element = ${rect(21,30,0,5)}`);
run("updateScore(); updateScore()");
assert.equal(run("state.score"), 1);
assert.equal(run("state.successfulStreak"), 1);
run(`state.activeBonus = {element:{...${rect(15,25,15,25)},remove(){}}}`);
run("collectOrRemoveBonus(); collectOrRemoveBonus()");
assert.equal(run("state.score"), 6);
assert.equal(run("state.successfulStreak"), 1);
console.log("Passed collision bounds, one-time collision, scoring boundary, duplicate scoring and bonus checks.");

for (const damage of [
  "state.score = NaN", "state.lives = -1", "characterPosition.y = Infinity",
  "state.verticalVelocity = NaN", "activeObstacles[0].x = NaN",
  "state.timeUntilNextObstacle = NaN", "state.obstacleSpeedMultiplier = Infinity",
  "state.previousFrameTime = Infinity",
  "state.activeBonus = {element:{remove(){}},x:NaN,y:190,speed:400}",
]) {
  const check = setup();
  check("state.bestScore = 42; setGameState('playing')");
  check(damage);
  check("gameLoop(100)");
  assert.equal(check("state.gameState"), "ready", damage);
  assert.equal(check("state.score"), 0);
  assert.equal(check("state.lives"), 3);
  assert.equal(check("state.bestScore"), 42);
  assert.equal(check("state.animationFrameId"), null);
  assert.equal(check("hasValidRunState()"), true);
  assert.match(check("resetMessage.textContent"), /Забег сброшен/);
  check("setGameState('playing'); gameLoop(200); gameLoop(216)");
  assert.equal(check("state.gameState"), "playing");
  assert.equal(check("state.animationFrameId"), 1);
}
const normal = setup();
normal("setGameState('playing'); gameLoop(100); gameLoop(116)");
assert.equal(normal("state.gameState"), "playing");
assert.equal(normal("state.previousFrameTime"), 116);
normal("gameLoop(115)");
assert.equal(normal("state.gameState"), "ready");
console.log("Passed invalid-state recovery, preserved record, restart, normal frames and reversed-clock checks.");

const render = setup();
assert.equal(render(`(() => {
  let writes = 0;
  const element = {style: new Proxy({}, {set(target, key, value) {
    writes += 1; target[key] = value; return true;
  }})};
  setPositionStyle(element, "left", 10);
  setPositionStyle(element, "left", 10);
  setPositionStyle(element, "left", 20);
  return writes;
})()`), 2);
render("state.backgroundElapsedTime = 15000; updateBackground()");
assert.equal(render("playfield.dataset.background"), "mint");
console.log("Passed unchanged-position write suppression and background transition checks.");

const balance = setup();
function passObstacle() {
  balance("activeObstacles.length = 0");
  balance(`activeObstacles.push({element:${rect(21,30,0,5)},passed:false})`);
  balance("updateScore()");
}
for (let i = 0; i < 3; i += 1) passObstacle();
assert.equal(balance("state.score"), 3);
assert.equal(balance("createObstacle().speed"), 455);
balance(`state.activeBonus = {element:{...${rect(15,25,15,25)},remove(){}}}`);
balance("collectOrRemoveBonus(); collectOrRemoveBonus()");
assert.equal(balance("state.score"), 8);
assert.equal(balance("state.clearedObstacles"), 3);
assert.equal(balance("createObstacle().speed"), 455);
passObstacle();
assert.equal(balance("createObstacle().speed"), 465);
for (let i = 4; i < 8; i += 1) passObstacle();
assert.equal(balance("createObstacle().speed"), 500);
console.log("Passed bonus-independent acceleration: 455, 465 and 500 px/s.");
