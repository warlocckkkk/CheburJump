import { config } from "./config.js";
const { firstAchievementTarget, leaderboardKey, bestScoreKey, initialLives, bonusPoints, groundLevel, obstacleGroundLevel, obstacleLevels, obstacleStartX, characterXRatio, obstacleReadyXRatio, bonusLevel, bonusEveryObstacles, jumpSpeed, gravity, initialObstacleSpeed, obstacleSpeedStep, maxObstacleSpeed, difficultySpeed, millisecondsPerSecond, maxFrameDelta, obstacleRecoveryTime, minObstacleDelay, maxObstacleDelay, backgroundChangeInterval, backgroundThemes, jumpSoundDuration, jumpSoundFrequency, jumpSoundVolume, slowdownEveryObstacles, slowdownMultiplier } = config;
import { state } from "./state.js";
import { integrateJump } from "./physics.js";
import { beginnerHint, playfield, character, characterParts, obstacles, achievement, streakElement, scoreElement, bestScoreElement, livesElement, resultScreen, resultTitleElement, resultScoreElement, resultBestScoreElement, messageElement, statusElement, announcement, mainMenu, gameCard, soundToggle, colorThemeSelect, difficultySelect, playerNameInput, resultPlayer, resetProgressButton, resetMessage, startButton, pauseButton, finishButton, restartButton, leaderboard, leaderboardMessage } from "./ui.js";




































const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");









// Горизонтальные коэффициенты — доли ширины поля, остальные позиции — пиксели.


// Приподнятый мандарин тоже можно перепрыгнуть обычным прыжком.




// Бонус находится выше стоящего персонажа, но в пределах обычного прыжка.



// Скорости — пиксели в секунду, гравитация — пиксели в секунду за секунду.








// Временные интервалы заданы в миллисекундах.


// Перед случайной паузой оставляем время на прыжок и приземление.




// Две дневные палитры, затем вечер; полный цикл занимает 45 секунд игры.


// Звук: длительность в секундах, частота в герцах, громкость от 0 до 1.






















// x — расстояние от левого края поля, y — высота над его нижним краем, в пикселях.
const characterPosition = { x: 0, y: groundLevel };
const activeObstacles = [];

function loadLeaderboard() {
  try {
    const entries = JSON.parse(localStorage.getItem(leaderboardKey));
    if (!Array.isArray(entries)) return [];
    return entries.filter((entry) =>
      entry && typeof entry.name === "string" && entry.name.trim().length > 0 &&
      entry.name.length <= 30 && Number.isSafeInteger(entry.score) && entry.score >= 0
    );
  } catch {
    return [];
  }
}

function saveAndShowResult() {
  const scores = new Map();
  for (const entry of [...loadLeaderboard(), { name: state.playerName, score: state.score }]) {
    scores.set(entry.name, Math.max(scores.get(entry.name) ?? 0, entry.score));
  }
  const entries = Array.from(scores, ([name, score]) => ({ name, score }))
    .sort((a, b) => b.score - a.score);
  leaderboardMessage.textContent = "";
  try {
    localStorage.setItem(leaderboardKey, JSON.stringify(entries));
  } catch {
    leaderboardMessage.textContent = "Хранилище недоступно. Этот результат показан только до закрытия страницы.";
  }
  leaderboard.replaceChildren();
  for (const entry of entries) {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    const scoreCell = document.createElement("td");
    nameCell.textContent = entry.name;
    scoreCell.textContent = entry.score;
    row.append(nameCell, scoreCell);
    leaderboard.append(row);
  }
}

function loadBestScore() {
  try {
    const savedScore = Number(localStorage.getItem(bestScoreKey));
    return Number.isSafeInteger(savedScore) && savedScore >= 0 ? savedScore : 0;
  } catch {
    return 0;
  }
}

function updateBestScore() {
  if (state.score <= state.bestScore) return;

  state.bestScore = Math.max(state.score, loadBestScore());
  bestScoreElement.textContent = state.bestScore;
  resultBestScoreElement.textContent = state.bestScore;

  try {
    localStorage.setItem(bestScoreKey, String(state.bestScore));
  } catch {
    // Если хранилище недоступно, рекорд останется только до перезагрузки страницы.
  }
}

function setPositionStyle(element, property, value) {
  const pixels = `${value}px`;
  if (element.style[property] !== pixels) element.style[property] = pixels;
}

function updatePositions() {
  const fieldWidth = playfield.clientWidth;
  characterPosition.x = fieldWidth * characterXRatio;

  setPositionStyle(character, "left", characterPosition.x);
  setPositionStyle(character, "bottom", characterPosition.y);

  for (const obstacle of activeObstacles) {
    const x = state.gameState === "ready"
      ? fieldWidth * obstacleReadyXRatio - obstacle.element.offsetWidth
      : obstacle.x;
    setPositionStyle(obstacle.element, "left", x);
    setPositionStyle(obstacle.element, "bottom", obstacle.y);
  }

  if (state.activeBonus) {
    setPositionStyle(state.activeBonus.element, "left", state.activeBonus.x);
    setPositionStyle(state.activeBonus.element, "bottom", state.activeBonus.y);
  }
}

function updateBackground() {
  const themeIndex = Math.floor(state.backgroundElapsedTime / backgroundChangeInterval) % backgroundThemes.length;
  const theme = backgroundThemes[themeIndex];
  if (playfield.dataset.background !== theme) playfield.dataset.background = theme;
}

function updateJump(deltaTime) {
  if (!state.isJumping) return;

  const deltaSeconds = deltaTime / millisecondsPerSecond;
  const next = integrateJump(characterPosition.y, state.verticalVelocity, gravity, deltaSeconds);
  characterPosition.y = next.y;
  state.verticalVelocity = next.velocity;

  if (characterPosition.y <= groundLevel && state.verticalVelocity <= 0) {
    resetJump();
    showLandingDust();
    if (!state.preserveScoreMessage) {
      messageElement.textContent = activeObstacles.some((obstacle) => !obstacle.passed)
        ? "Чебурашка на земле. Коснись поля, кликни по нему или нажми пробел либо ↑ для нового прыжка."
        : "Чебурашка на земле. Жди следующий мандарин.";
    }
  }
}

function isTouchingCharacter(element) {
  const objectBounds = element.getBoundingClientRect();
  // Границы деталей учитывают CSS-масштаб и исключают пустое место вокруг спрайта.
  for (const part of characterParts) {
    const characterBounds = part.getBoundingClientRect();
    if (
      characterBounds.left <= objectBounds.right &&
      characterBounds.right >= objectBounds.left &&
      characterBounds.top <= objectBounds.bottom &&
      characterBounds.bottom >= objectBounds.top
    ) {
      return true;
    }
  }

  return false;
}

function hasCollision() {
  const obstacle = activeObstacles.find((obstacle) =>
    !obstacle.collisionHandled && isTouchingCharacter(obstacle.element)
  );
  if (!obstacle) return false;

  // Помечаем контакт до обработки потери жизни.
  obstacle.collisionHandled = true;
  return true;
}

function updateScore() {
  const characterRight = Math.max(
    ...Array.from(characterParts, (part) => part.getBoundingClientRect().right)
  );

  for (const obstacle of activeObstacles) {
    if (obstacle.passed) continue;

    const obstacleBounds = obstacle.element.getBoundingClientRect();
    if (obstacleBounds.left > characterRight) {
      obstacle.passed = true;
      state.clearedObstacles += 1;
      state.successfulStreak += 1;
      streakElement.textContent = state.successfulStreak;
      if (state.clearedObstacles === firstAchievementTarget) {
        achievement.hidden = false;
        achievement.textContent = "Достижение «Первые пять» — пять препятствий пройдено за забег!";
        announcement.textContent = achievement.textContent;
      }
      state.score += 1;
      scoreElement.textContent = state.score;
      updateBestScore();
      state.preserveScoreMessage = true;
      messageElement.textContent = `Мандарин позади! +1 очко. Текущий счёт: ${state.score}.`;
    }
  }
}

function getObstacleDelay() {
  const randomDelay = minObstacleDelay + Math.floor(Math.random() * (maxObstacleDelay - minObstacleDelay + 1));
  return obstacleRecoveryTime + randomDelay;
}

function createObstacle(y = obstacleGroundLevel) {
  const element = document.createElement("span");
  element.className = state.obstaclesSpawned % 2 === 0 ? "obstacle" : "obstacle obstacle--apple";
  element.setAttribute("aria-hidden", "true");
  const sprite = document.createElement("span");
  sprite.className = "obstacle__sprite";
  element.append(sprite);
  obstacles.append(element);

  const obstacle = {
    element,
    x: obstacleStartX,
    y,
    // Уже летящие мандарины не меняют скорость при появлении следующего.
    speed: Math.min(initialObstacleSpeed + state.clearedObstacles * obstacleSpeedStep, maxObstacleSpeed) * state.obstacleSpeedMultiplier,
    passed: false,
    collisionHandled: false,
  };
  activeObstacles.push(obstacle);
  state.obstaclesSpawned += 1;
  return obstacle;
}

function clearBonus() {
  if (state.activeBonus) state.activeBonus.element.remove();
  state.activeBonus = null;
}

function createBonus(obstacle) {
  clearBonus();
  const element = document.createElement("span");
  element.className = "obstacle obstacle--bonus";
  element.setAttribute("aria-hidden", "true");
  const sprite = document.createElement("span");
  sprite.className = "obstacle__sprite";
  sprite.textContent = "★";
  element.append(sprite);
  obstacles.append(element);
  state.activeBonus = {
    element,
    x: obstacle.x + (obstacle.element.offsetWidth - element.offsetWidth) / 2,
    y: bonusLevel,
    speed: obstacle.speed,
  };
}

function collectOrRemoveBonus() {
  if (!state.activeBonus) return;

  if (isTouchingCharacter(state.activeBonus.element)) {
    clearBonus();
    state.score += bonusPoints;
    scoreElement.textContent = state.score;
    updateBestScore();
    state.preserveScoreMessage = true;
    messageElement.textContent = `Бонусная мандаринка собрана! +${bonusPoints} очков. Текущий счёт: ${state.score}.`;
    announcement.textContent = messageElement.textContent;
  } else if (state.activeBonus.x > playfield.clientWidth) {
    clearBonus();
  }
}

// Раз в 12 препятствий один фрукт получает более спокойную скорость.



function updateObstacles(deltaTime) {
  for (const obstacle of activeObstacles) {
    obstacle.x += deltaTime / millisecondsPerSecond * obstacle.speed;
  }
  if (state.activeBonus) state.activeBonus.x += deltaTime / millisecondsPerSecond * state.activeBonus.speed;

  state.timeUntilNextObstacle -= deltaTime;
  if (state.timeUntilNextObstacle <= 0) {
    const extraTime = -state.timeUntilNextObstacle;
    const levelIndex = Math.floor(Math.random() * obstacleLevels.length);
    const obstacle = createObstacle(obstacleLevels[levelIndex]);
    const isSlowdown = state.obstaclesSpawned % slowdownEveryObstacles === 0;
    if (isSlowdown) obstacle.speed *= slowdownMultiplier;
    obstacle.x += extraTime / millisecondsPerSecond * obstacle.speed;
    if (state.obstaclesSpawned % bonusEveryObstacles === 0) createBonus(obstacle);
    state.timeUntilNextObstacle = getObstacleDelay() - extraTime;
    state.preserveScoreMessage = false;
    messageElement.textContent = isSlowdown
      ? "Передышка! Этот фрукт движется на четверть медленнее."
      : "Новый фрукт приближается. Выбирай момент для прыжка.";
    if (isSlowdown) announcement.textContent = messageElement.textContent;
  }
}

function removeOffscreenObstacles() {
  for (let index = activeObstacles.length - 1; index >= 0; index -= 1) {
    if (activeObstacles[index].x > playfield.clientWidth) {
      activeObstacles[index].element.remove();
      activeObstacles.splice(index, 1);
    }
  }
}

function hasValidRunState() {
  const validCounter = (value) => Number.isSafeInteger(value) && value >= 0;
  const validObject = (object) => object && Number.isFinite(object.x) &&
    Number.isFinite(object.y) && Number.isFinite(object.speed) && object.speed > 0;
  return [state.score, state.clearedObstacles, state.successfulStreak, state.obstaclesSpawned].every(validCounter) &&
    Number.isInteger(state.lives) && state.lives > 0 && state.lives <= initialLives &&
    Number.isFinite(characterPosition.y) && characterPosition.y >= groundLevel &&
    Number.isFinite(state.verticalVelocity) &&
    Number.isFinite(state.obstacleSpeedMultiplier) && state.obstacleSpeedMultiplier > 0 &&
    Number.isFinite(state.backgroundElapsedTime) && state.backgroundElapsedTime >= 0 &&
    Number.isFinite(state.timeUntilNextObstacle) &&
    activeObstacles.every(validObject) && (!state.activeBonus || validObject(state.activeBonus));
}

function recoverRun() {
  // Сбрасываем только текущий забег, не записывая повреждённый результат.
  state.obstacleSpeedMultiplier = difficultySpeed.get(difficultySelect.value) ?? 1;
  setGameState("ready");
  const message = "Забег сброшен из-за ошибки состояния. Можно начать заново; сохранённые результаты не удалены.";
  resetMessage.textContent = message;
  announcement.textContent = message;
  startButton.focus();
}

function gameLoop(timestamp) {
  state.animationFrameId = null;
  if (state.gameState !== "playing") return;
  if (!hasValidRunState() || !Number.isFinite(timestamp) ||
      (state.previousFrameTime !== null &&
        (!Number.isFinite(state.previousFrameTime) || timestamp < state.previousFrameTime))) {
    recoverRun();
    return;
  }

  // После долгого перерыва не перескакиваем через препятствие и не выдаём бесплатное очко.
  const deltaTime = state.previousFrameTime === null ? 0 : Math.min(timestamp - state.previousFrameTime, maxFrameDelta);
  state.backgroundElapsedTime += deltaTime;
  updateBackground();
  updateObstacles(deltaTime);
  updateJump(deltaTime);
  state.previousFrameTime = timestamp;
  updatePositions();

  if (hasCollision()) {
    state.successfulStreak = 0;
    streakElement.textContent = state.successfulStreak;
    state.lives -= 1;
    livesElement.textContent = state.lives;

    if (state.lives === 0) {
      setGameState("finished");
      return;
    }

    resetScene();
    updatePositions();
    messageElement.textContent = state.lives === 1
      ? "Столкновение! Осталась последняя жизнь. Мандарины начинают путь заново."
      : `Столкновение! Осталось ${state.lives} жизни. Мандарины начинают путь заново.`;
    announcement.textContent = messageElement.textContent;
  } else {
    updateScore();
    collectOrRemoveBonus();
    removeOffscreenObstacles();
  }

  state.animationFrameId = requestAnimationFrame(gameLoop);
}

function startGameLoop() {
  if (state.animationFrameId !== null) return;
  state.previousFrameTime = null;
  updatePositions();
  state.animationFrameId = requestAnimationFrame(gameLoop);
}

function stopGameLoop() {
  stopJumpSound();
  if (state.animationFrameId !== null) {
    cancelAnimationFrame(state.animationFrameId);
    state.animationFrameId = null;
  }
  state.previousFrameTime = null;
}

function resetJump() {
  clearLandingDust();
  stopJumpSound();
  state.isJumping = false;
  state.verticalVelocity = 0;
  characterPosition.y = groundLevel;
  updateCharacterMotion();
}

function clearLandingDust() {
  if (state.landingDust) state.landingDust.remove();
  state.landingDust = null;
}

function showLandingDust() {
  clearLandingDust();
  if (reducedMotion.matches) return;

  const dust = document.createElement("span");
  dust.className = "landing-dust";
  dust.setAttribute("aria-hidden", "true");
  dust.addEventListener("animationend", () => {
    dust.remove();
    if (state.landingDust === dust) state.landingDust = null;
  }, { once: true });
  character.append(dust);
  state.landingDust = dust;
}

function updateCharacterMotion() {
  character.dataset.motion = state.isJumping
    ? "jumping"
    : state.gameState === "playing" ? "running" : state.gameState;
}

function resetScene() {
  resetJump();
  clearBonus();
  obstacles.replaceChildren();
  activeObstacles.length = 0;
  state.obstaclesSpawned = 0;
  createObstacle();
  state.timeUntilNextObstacle = getObstacleDelay();
  state.preserveScoreMessage = false;
}

function setGameState(nextState) {
  state.gameState = nextState;
  beginnerHint.hidden = nextState !== "playing" || state.hasTriedJump;
  mainMenu.hidden = nextState !== "ready";
  gameCard.hidden = nextState === "ready";
  obstacles.dataset.state = state.gameState;
  state.preserveScoreMessage = false;
  const isPlaying = state.gameState === "playing";
  const isPaused = state.gameState === "paused";
  const isGameOver = state.gameState === "finished" && state.lives === 0;

  if (state.gameState === "ready") {
    state.backgroundElapsedTime = 0;
    updateBackground();
    state.score = 0;
    state.clearedObstacles = 0;
    state.successfulStreak = 0;
    streakElement.textContent = state.successfulStreak;
    achievement.hidden = true;
    resetScene();
    scoreElement.textContent = state.score;
    state.lives = initialLives;
    livesElement.textContent = state.lives;
  }

  updateCharacterMotion();
  if (isPlaying) startGameLoop();
  else {
    stopGameLoop();
    updatePositions();
  }

  playfield.setAttribute("aria-disabled", String(!isPlaying));
  playfield.tabIndex = isPlaying ? 0 : -1;
  startButton.disabled = state.gameState !== "ready";
  pauseButton.disabled = !isPlaying && !isPaused;
  pauseButton.textContent = isPaused ? "Продолжить" : "Пауза";
  pauseButton.setAttribute("aria-pressed", String(isPaused));
  finishButton.disabled = !isPlaying && !isPaused;
  restartButton.disabled = state.gameState === "ready";
  statusElement.parentElement.dataset.state = isGameOver ? "lost" : state.gameState;
  playfield.hidden = state.gameState === "finished";
  resultScreen.hidden = state.gameState !== "finished";

  if (state.gameState === "finished") {
    clearLandingDust();
    resultPlayer.textContent = state.playerName;
    saveAndShowResult();
    resultTitleElement.textContent = isGameOver ? "Жизни закончились" : "Тренировка завершена";
    resultScoreElement.textContent = state.score;
    restartButton.focus();
  }

  if (state.gameState === "ready") {
    statusElement.textContent = "Готов к старту";
    announcement.textContent = "";
    messageElement.textContent = "Нажми «Старт», чтобы начать тренировку.";
  } else if (isPlaying) {
    statusElement.textContent = "Игра идёт";
    announcement.textContent = "Игра идёт.";
    messageElement.textContent = state.isJumping
      ? "Прыжок продолжается. Дождись приземления перед следующим прыжком."
      : activeObstacles.some((obstacle) => !obstacle.passed)
        ? "Касание поля, клик, пробел или ↑ — прыжок. Перепрыгни мандарины."
        : "Жди следующий мандарин: промежуток между появлениями меняется.";
  } else if (isPaused) {
    statusElement.textContent = "Пауза";
    announcement.textContent = "Пауза.";
    messageElement.textContent = "Пауза: всё движение остановлено. Нажми «Продолжить», чтобы играть с того же места.";
  } else {
    statusElement.textContent = isGameOver ? "Проигрыш" : "Завершено";
    announcement.textContent = `${resultTitleElement.textContent}. Итоговый счёт: ${state.score}.`;
    messageElement.textContent = isGameOver
      ? "Жизни закончились. Нажми пробел или «Заново», чтобы начать новую тренировку."
      : "Тренировка завершена. Нажми пробел или «Заново», чтобы начать ещё раз.";
  }
}

resetProgressButton.addEventListener("click", () => {
  if (state.gameState !== "ready") return;
  if (!window.confirm("Удалить рекорд и все результаты по именам в этом браузере?")) return;

  try {
    localStorage.removeItem(bestScoreKey);
    localStorage.removeItem(leaderboardKey);
  } catch {
    resetMessage.textContent = "Не удалось полностью удалить сохранённые результаты. Попробуй ещё раз.";
    return;
  }
  state.bestScore = 0;
  bestScoreElement.textContent = state.bestScore;
  resultBestScoreElement.textContent = state.bestScore;
  leaderboard.replaceChildren();
  leaderboardMessage.textContent = "";
  resetMessage.textContent = "Рекорд и таблица результатов сброшены.";
});

colorThemeSelect.addEventListener("change", () => {
  document.documentElement.dataset.colorTheme = colorThemeSelect.value === "mint" ? "mint" : "peach";
});

soundToggle.addEventListener("change", () => {
  if (!soundToggle.checked) stopJumpSound();
});

startButton.addEventListener("click", () => {
  if (state.gameState !== "ready") return;
  playerNameInput.value = playerNameInput.value.trim();
  if (!playerNameInput.reportValidity()) return;
  state.playerName = playerNameInput.value;
  state.obstacleSpeedMultiplier = difficultySpeed.get(difficultySelect.value) ?? 1;
  resetScene();
  setGameState("playing");
  playfield.focus();
});

pauseButton.addEventListener("click", () => {
  if (state.gameState === "playing") {
    setGameState("paused");
  } else if (state.gameState === "paused") {
    setGameState("playing");
    playfield.focus();
  }
});

finishButton.addEventListener("click", () => {
  if (state.gameState !== "playing" && state.gameState !== "paused") return;
  setGameState("finished");
});

function restartGame() {
  if (state.gameState === "ready") return;

  setGameState("ready");
  setGameState("playing");
  playfield.focus();
}

restartButton.addEventListener("click", restartGame);

function stopJumpSound() {
  // Отменяем также звук, который ещё ждёт разрешения браузера на запуск.
  state.jumpSoundRequestId += 1;
  if (state.activeJumpSound) {
    state.activeJumpSound.stop();
    state.activeJumpSound = null;
  }
}

async function playJumpSound() {
  if (!soundToggle.checked) return;

  const requestId = ++state.jumpSoundRequestId;

  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    // Один контекст на игру; создаём его только после клика или нажатия клавиши.
    if (!state.jumpAudioContext || state.jumpAudioContext.state === "closed") {
      state.jumpAudioContext = new AudioContext();
    }
    if (state.jumpAudioContext.state !== "running") await state.jumpAudioContext.resume();
    if (requestId !== state.jumpSoundRequestId || state.gameState !== "playing" || !state.isJumping) return;
    if (state.jumpAudioContext.state !== "running") return;

    const oscillator = state.jumpAudioContext.createOscillator();
    const volume = state.jumpAudioContext.createGain();
    const startTime = state.jumpAudioContext.currentTime;
    const endTime = startTime + jumpSoundDuration;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(jumpSoundFrequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(jumpSoundFrequency * 2, endTime);
    volume.gain.setValueAtTime(0, startTime);
    volume.gain.linearRampToValueAtTime(jumpSoundVolume, startTime + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, endTime);
    oscillator.connect(volume);
    volume.connect(state.jumpAudioContext.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      volume.disconnect();
      if (state.activeJumpSound === oscillator) state.activeJumpSound = null;
    };
    oscillator.start(startTime);
    oscillator.stop(endTime);
    state.activeJumpSound = oscillator;
  } catch {
    // Если звук недоступен или заблокирован, прыжок и игра продолжаются без него.
  }
}

function registerTrainingJump() {
  if (state.gameState !== "playing" || state.isJumping) return;

  state.hasTriedJump = true;
  beginnerHint.hidden = true;
  clearLandingDust();
  state.preserveScoreMessage = false;
  state.isJumping = true;
  state.verticalVelocity = jumpSpeed;
  updateCharacterMotion();
  messageElement.textContent =
    "Прыжок! Дождись приземления перед следующим прыжком.";
  playJumpSound();
}

playfield.addEventListener("click", registerTrainingJump);

playfield.addEventListener("keydown", (event) => {
  if (state.gameState !== "playing") return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== "Enter" && event.key !== " " && event.key !== "ArrowUp") return;

  event.preventDefault();
  if (!event.repeat) registerTrainingJump();
});

document.addEventListener("keydown", (event) => {
  if (state.gameState !== "finished" || event.key !== " ") return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

  event.preventDefault();
  if (!event.repeat) restartGame();
});

window.addEventListener("resize", updatePositions);
reducedMotion.addEventListener("change", (event) => {
  if (event.matches) clearLandingDust();
});

state.bestScore = loadBestScore();
bestScoreElement.textContent = state.bestScore;
resultBestScoreElement.textContent = state.bestScore;
setGameState("ready");
document.querySelector("#loading-screen").hidden = true;
