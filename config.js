export const config = {
  firstAchievementTarget: 5,
  leaderboardKey: "cheburJump.leaderboard",
  bestScoreKey: "cheburJump.bestScore",
  initialLives: 3,
  bonusPoints: 5,
  // Горизонтальные коэффициенты — доли ширины поля, остальные позиции — пиксели.
  groundLevel: 36,
  obstacleGroundLevel: 38,
  // Приподнятый мандарин тоже можно перепрыгнуть обычным прыжком.
  obstacleLevels: [38, 56],
  obstacleStartX: -80,
  characterXRatio: 0.2,
  obstacleReadyXRatio: 0.81,
  // Бонус находится выше стоящего персонажа, но в пределах обычного прыжка.
  bonusLevel: 190,
  bonusEveryObstacles: 3,
  // Скорости — пиксели в секунду, гравитация — пиксели в секунду за секунду.
  jumpSpeed: 680,
  gravity: 2100,
  initialObstacleSpeed: 425,
  obstacleSpeedStep: 10,
  maxObstacleSpeed: 500,
  difficultySpeed: new Map([["easy", 0.85], ["normal", 1], ["hard", 1.1]]),
  // Временные интервалы заданы в миллисекундах.
  millisecondsPerSecond: 1000,
  maxFrameDelta: 50,
  // Перед случайной паузой оставляем время на прыжок и приземление.
  obstacleRecoveryTime: 750,
  minObstacleDelay: 250,
  maxObstacleDelay: 900,
  backgroundChangeInterval: 15000,
  // Две дневные палитры, затем вечер; полный цикл занимает 45 секунд игры.
  backgroundThemes: ["sky", "mint", "evening"],
  // Звук: длительность в секундах, частота в герцах, громкость от 0 до 1.
  jumpSoundDuration: 0.12,
  jumpSoundFrequency: 440,
  jumpSoundVolume: 0.06,
  // Раз в 12 препятствий один фрукт получает более спокойную скорость.
  slowdownEveryObstacles: 12,
  slowdownMultiplier: 0.75,
};
