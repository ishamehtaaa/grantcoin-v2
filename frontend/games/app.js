const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const pickerButtons = [...document.querySelectorAll(".picker-btn")];
const ticketCount = document.getElementById("ticket-count");
const scoreValue = document.getElementById("score-value");
const rewardValue = document.getElementById("reward-value");
const bestValue = document.getElementById("best-value");
const statusValue = document.getElementById("status-value");
const gameDescription = document.getElementById("game-description");
const controlList = document.getElementById("control-list");
const unlockGrid = document.getElementById("unlock-grid");
const goalCrossy = document.getElementById("goal-crossy");
const goalBreakout = document.getElementById("goal-breakout");
const goalFlappy = document.getElementById("goal-flappy");
const goalWallet = document.getElementById("goal-wallet");
const touchControls = document.querySelector(".touch-controls");
const difficultySelect = document.getElementById("difficulty-select");

const STORAGE_KEY = "reward-rush-arcade";
const ASSET_PATHS = {
  frog: "./assets/frog.svg",
  fox: "./assets/fox.svg",
  car: "./assets/car-red.svg",
  truck: "./assets/truck-blue.svg",
  coin: "./assets/coin.svg",
  gem: "./assets/gem.svg",
  paddle: "./assets/paddle-gold.svg",
  ball: "./assets/ball-star.svg"
};

const unlockCatalog = [
  {
    id: "frog",
    name: "Neon Hopper",
    game: "crossy",
    cost: 0,
    asset: "frog",
    unlockText: "Starter runner for lane hopping."
  },
  {
    id: "fox",
    name: "Street Fox",
    game: "crossy",
    cost: 120,
    asset: "fox",
    unlockText: "Smaller hitbox feel, same rules, better swagger."
  },
  {
    id: "gold",
    name: "Gold Edge",
    game: "breakout",
    cost: 0,
    asset: "paddle",
    unlockText: "Starter paddle skin."
  },
  {
    id: "starball",
    name: "Star Ball",
    game: "breakout",
    cost: 160,
    asset: "ball",
    unlockText: "Turns the ball trail into a bright starburst."
  }
];

const defaultState = {
  tickets: 0,
  activeGame: "crossy",
  difficulty: "normal",
  bests: { crossy: 0, breakout: 0, flappy: 0 },
  goals: { crossyClears: 0, goldenBricks: 0, flappyPipes: 0, ticketsEarned: 0 },
  unlocked: ["frog", "gold"],
  equipped: { crossy: "frog", breakout: "gold" }
};

const DIFFICULTY_PRESETS = {
  easy: {
    crossy: { laneSpeedMin: 54, laneSpeedMax: 88, coinChance: 0.68, grace: 1.2, moveCooldown: 0.06 },
    breakout: { paddleWidth: 188, paddleSpeed: 590, ballVx: 185, ballVy: -215, paddleBounce: 275, ballAccel: 1.006 },
    flappy: { gravity: 0.24, flapPower: -5.5, pipeSpeed: 150, pipeGap: 232, spawnEvery: 1.6 },
  },
  normal: {
    crossy: { laneSpeedMin: 68, laneSpeedMax: 124, coinChance: 0.55, grace: 0.9, moveCooldown: 0.08 },
    breakout: { paddleWidth: 172, paddleSpeed: 540, ballVx: 210, ballVy: -245, paddleBounce: 300, ballAccel: 1.01 },
    flappy: { gravity: 0.285, flapPower: -5.7, pipeSpeed: 176, pipeGap: 212, spawnEvery: 1.45 },
  },
  hard: {
    crossy: { laneSpeedMin: 86, laneSpeedMax: 156, coinChance: 0.4, grace: 0.68, moveCooldown: 0.1 },
    breakout: { paddleWidth: 154, paddleSpeed: 500, ballVx: 245, ballVy: -280, paddleBounce: 340, ballAccel: 1.018 },
    flappy: { gravity: 0.34, flapPower: -6.05, pipeSpeed: 212, pipeGap: 186, spawnEvery: 1.28 },
  },
};

function getDifficultyKey() {
  return DIFFICULTY_PRESETS[state.difficulty] ? state.difficulty : "normal";
}

let state = loadState();
const keys = new Set();
const images = {};
let lastFrame = performance.now();

const crossy = {
  name: "Lane Arbitrage",
  description: "Cross volatile lanes, scoop token drops, and hit the payout row before liquidation.",
  controls: [
    "Move with arrow keys or WASD",
    "Tap space to start the run",
    "Token pickups and row depth both boost the payout"
  ],
  reset() {
    const preset = DIFFICULTY_PRESETS[getDifficultyKey()].crossy;
    this.started = false;
    this.ended = false;
    this.score = 0;
    this.reward = 0;
    this.flash = 0;
    this.player = { col: 4, row: 8, pulse: 0 };
    this.graceTimer = preset.grace;
    this.moveCooldown = 0;
    this.coins = [];
    this.lanes = Array.from({ length: 7 }, (_, index) => {
      const speed = preset.laneSpeedMin + Math.random() * (preset.laneSpeedMax - preset.laneSpeedMin);
      return {
        y: 120 + index * 62,
        dir: index % 2 === 0 ? 1 : -1,
        speed,
        cars: Array.from({ length: 3 }, (_, carIndex) => ({
          x: (carIndex * 280 + index * 60) % 1040 - 40,
          width: carIndex === 1 ? 110 : 84,
          type: carIndex === 1 ? "truck" : "car"
        }))
      };
    });
    this.spawnCoins();
  },
  spawnCoins() {
    const preset = DIFFICULTY_PRESETS[getDifficultyKey()].crossy;
    this.coins = [];
    for (let row = 1; row < 8; row += 1) {
      if (Math.random() < preset.coinChance) {
        this.coins.push({ row, col: Math.floor(Math.random() * 9), taken: false });
      }
    }
  },
  start() {
    if (!this.started || this.ended) {
      this.reset();
      this.started = true;
      this.ended = false;
      setStatus("Run live");
    }
  },
  update(dt) {
    if (!this.started || this.ended) {
      this.player.pulse += dt;
      return;
    }
    this.player.pulse += dt * 4;
    this.graceTimer = Math.max(0, this.graceTimer - dt);
    this.moveCooldown = Math.max(0, this.moveCooldown - dt);
    this.flash = Math.max(0, this.flash - dt * 2);
    this.lanes.forEach((lane) => {
      lane.cars.forEach((car) => {
        car.x += lane.dir * lane.speed * dt;
        if (lane.dir > 0 && car.x > 1040) car.x = -car.width - Math.random() * 180;
        if (lane.dir < 0 && car.x < -car.width - 120) car.x = 1020 + Math.random() * 180;
      });
    });

    this.checkCollisions();
  },
  move(dx, dy) {
    const preset = DIFFICULTY_PRESETS[getDifficultyKey()].crossy;
    if (!this.started || this.ended || this.moveCooldown > 0) return;
    const nextCol = Math.max(0, Math.min(8, this.player.col + dx));
    const nextRow = Math.max(0, Math.min(8, this.player.row + dy));
    if (nextCol === this.player.col && nextRow === this.player.row) return;
    this.player.col = nextCol;
    this.player.row = nextRow;
    this.moveCooldown = preset.moveCooldown;
    this.graceTimer = Math.max(this.graceTimer, 0.1);
    this.score = Math.max(this.score, (8 - this.player.row) * 25);
    const pickup = this.coins.find((coin) => !coin.taken && coin.row === this.player.row && coin.col === this.player.col);
    if (pickup) {
      pickup.taken = true;
      this.reward += 18;
      this.flash = 1;
    }
    if (this.player.row === 0) {
      this.reward += 40 + this.score;
      state.goals.crossyClears += 1;
      finishRun("crossy", this.score + 100, this.reward, "Position closed in profit");
      this.ended = true;
    }
  },
  checkCollisions() {
    if (this.player.row === 0 || this.player.row === 8 || this.graceTimer > 0) return;
    const lane = this.lanes[this.player.row - 1];
    const playerX = 72 + this.player.col * 96;
    for (const car of lane.cars) {
      if (playerX + 38 > car.x && playerX - 38 < car.x + car.width) {
        this.ended = true;
        finishRun("crossy", this.score, this.reward, "Liquidated");
        return;
      }
    }
  },
  draw() {
    drawBackgroundGrid("#193247", "#21425d");
    ctx.fillStyle = "#1f6f4f";
    ctx.fillRect(0, 0, canvas.width, 88);
    ctx.fillStyle = "#21425d";
    ctx.fillRect(0, 88, canvas.width, canvas.height - 176);
    ctx.fillStyle = "#1f6f4f";
    ctx.fillRect(0, canvas.height - 88, canvas.width, 88);

    for (let i = 0; i < this.lanes.length; i += 1) {
      const lane = this.lanes[i];
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(0, lane.y - 24, canvas.width, 48);
      lane.cars.forEach((car) => {
        const asset = images[car.type === "truck" ? "truck" : "car"];
        if (asset) {
          ctx.drawImage(asset, car.x, lane.y - 28, car.width, car.type === "truck" ? 56 : 48);
        }
      });
    }

    this.coins.filter((coin) => !coin.taken).forEach((coin) => {
      const x = 72 + coin.col * 96 - 20;
      const y = 92 + coin.row * 62 - 20;
      if (images.coin) ctx.drawImage(images.coin, x, y, 40, 40);
    });

    const playerAsset = images[state.equipped.crossy];
    const px = 72 + this.player.col * 96 - 32;
    const py = 92 + this.player.row * 62 - 30 + Math.sin(this.player.pulse * 4) * 4;
    if (playerAsset) ctx.drawImage(playerAsset, px, py, 64, 64);

    ctx.fillStyle = "rgba(255, 212, 71, 0.75)";
    ctx.fillRect(0, 0, canvas.width, 8);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 212, 71, ${this.flash * 0.25})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (this.graceTimer > 0) {
      ctx.strokeStyle = "rgba(0, 242, 195, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(72 + this.player.col * 96, 92 + this.player.row * 62, 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!this.started) drawCenterText("Press space to enter", "Route capital through traffic");
  }
};

const breakout = {
  name: "Brick Breakout",
  description: "Break resistance walls, chain rebounds, and farm vault payouts from golden blocks.",
  controls: [
    "Move with arrow keys or A and D",
    "Tap space to launch the ball",
    "Golden bricks pay extra vault toward unlocks"
  ],
  reset() {
    const preset = DIFFICULTY_PRESETS[getDifficultyKey()].breakout;
    this.started = false;
    this.ended = false;
    this.score = 0;
    this.reward = 0;
    this.combo = 0;
    this.flash = 0;
    this.paddle = {
      x: canvas.width / 2 - preset.paddleWidth / 2,
      y: canvas.height - 46,
      width: preset.paddleWidth,
      height: 20,
      speed: preset.paddleSpeed
    };
    this.ball = { x: canvas.width / 2, y: canvas.height - 72, vx: preset.ballVx, vy: preset.ballVy, size: 22, stuck: true };
    this.bricks = [];
    const colors = ["#58d5ff", "#6ef2a3", "#ffd447", "#ff8c61"];
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        this.bricks.push({
          x: 54 + col * 85,
          y: 84 + row * 34,
          width: 74,
          height: 24,
          hp: row === 2 && col % 3 === 0 ? 2 : 1,
          color: colors[row % colors.length],
          golden: row === 2 && col % 3 === 0
        });
      }
    }
  },
  start() {
    if (!this.started || this.ended) {
      this.reset();
      this.started = true;
      this.ended = false;
      setStatus("Serve up");
    } else if (this.ball.stuck) {
      this.ball.stuck = false;
      setStatus("Combo live");
    }
  },
  update(dt) {
    const preset = DIFFICULTY_PRESETS[getDifficultyKey()].breakout;
    if (!this.started || this.ended) return;
    const left = keys.has("ArrowLeft") || keys.has("a");
    const right = keys.has("ArrowRight") || keys.has("d");
    if (left) this.paddle.x -= this.paddle.speed * dt;
    if (right) this.paddle.x += this.paddle.speed * dt;
    this.paddle.x = Math.max(18, Math.min(canvas.width - this.paddle.width - 18, this.paddle.x));

    if (this.ball.stuck) {
      this.ball.x = this.paddle.x + this.paddle.width / 2;
      this.ball.y = this.paddle.y - 18;
      return;
    }

    this.flash = Math.max(0, this.flash - dt * 2);
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    if (this.ball.x < 12 || this.ball.x > canvas.width - 12) this.ball.vx *= -1;
    if (this.ball.y < 12) this.ball.vy *= -1;
    if (this.ball.y > canvas.height + 40) {
      this.ended = true;
      finishRun("breakout", this.score, this.reward, "Margin call");
      return;
    }

    if (
      this.ball.y + this.ball.size / 2 >= this.paddle.y &&
      this.ball.x >= this.paddle.x &&
      this.ball.x <= this.paddle.x + this.paddle.width &&
      this.ball.vy > 0
    ) {
      const offset = (this.ball.x - (this.paddle.x + this.paddle.width / 2)) / (this.paddle.width / 2);
      this.ball.vx = offset * preset.paddleBounce;
      this.ball.vy = -Math.abs(this.ball.vy) * preset.ballAccel;
      this.combo = 0;
    }

    for (const brick of this.bricks) {
      if (
        brick.hp > 0 &&
        this.ball.x + this.ball.size / 2 > brick.x &&
        this.ball.x - this.ball.size / 2 < brick.x + brick.width &&
        this.ball.y + this.ball.size / 2 > brick.y &&
        this.ball.y - this.ball.size / 2 < brick.y + brick.height
      ) {
        brick.hp -= 1;
        this.ball.vy *= -1;
        if (brick.hp <= 0) {
          this.combo += 1;
          this.score += 25 + this.combo * 4;
          this.reward += brick.golden ? 20 : 8;
          if (brick.golden) state.goals.goldenBricks += 1;
          this.flash = brick.golden ? 1 : 0.35;
        }
        break;
      }
    }

    if (this.bricks.every((brick) => brick.hp <= 0)) {
      this.ended = true;
      this.reward += 60;
      finishRun("breakout", this.score + 150, this.reward, "Wall cleared");
    }
  },
  draw() {
    drawBackgroundGrid("#111727", "#182239");
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let i = 0; i < 40; i += 1) {
      ctx.fillRect((i * 71) % canvas.width, (i * 37) % canvas.height, 2, 2);
    }

    this.bricks.forEach((brick) => {
      if (brick.hp <= 0) return;
      ctx.fillStyle = brick.golden ? "#ffd447" : brick.color;
      ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
      ctx.strokeStyle = "rgba(9, 16, 24, 0.4)";
      ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);
      if (brick.golden && images.gem) ctx.drawImage(images.gem, brick.x + 24, brick.y - 4, 28, 28);
    });

    if (images.paddle) ctx.drawImage(images.paddle, this.paddle.x, this.paddle.y - 8, this.paddle.width, 36);
    else {
      ctx.fillStyle = "#f5b83a";
      ctx.fillRect(this.paddle.x, this.paddle.y, this.paddle.width, this.paddle.height);
    }

    if (state.equipped.breakout === "starball" && images.ball) {
      ctx.drawImage(images.ball, this.ball.x - 15, this.ball.y - 15, 30, 30);
    } else {
      ctx.beginPath();
      ctx.fillStyle = "#ffffff";
      ctx.arc(this.ball.x, this.ball.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 212, 71, ${this.flash * 0.22})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (!this.started) drawCenterText("Press space to launch", "Break golden walls for vault yield");
  }
};

const flappy = {
  name: "Pipe Volatility",
  description: "Tap to keep altitude, pass each pipe gap, and convert survival into vault payout.",
  controls: [
    "Press space, W, or up arrow to flap",
    "Avoid hitting pipes and floor",
    "Each passed pipe increases payout"
  ],
  reset() {
    const preset = DIFFICULTY_PRESETS[getDifficultyKey()].flappy;
    this.started = false;
    this.ended = false;
    this.score = 0;
    this.reward = 0;
    this.birdX = 220;
    this.birdY = 320;
    this.birdVy = 0;
    this.gravity = preset.gravity;
    this.flapPower = preset.flapPower;
    this.pipeSpeed = preset.pipeSpeed;
    this.pipeGap = preset.pipeGap;
    this.pipeWidth = 90;
    this.spawnTimer = -0.55;
    this.spawnEvery = preset.spawnEvery;
    this.pipes = [];
  },
  start() {
    if (!this.started || this.ended) {
      this.reset();
      this.started = true;
      this.ended = false;
      setStatus("Run live");
      return;
    }
    this.flap();
  },
  flap() {
    if (!this.started || this.ended) return;
    this.birdVy = this.flapPower;
  },
  spawnPipe() {
    const margin = 90;
    const gapTop = margin + Math.random() * (canvas.height - margin * 2 - this.pipeGap);
    this.pipes.push({ x: canvas.width + this.pipeWidth, gapTop, passed: false });
  },
  update(dt) {
    if (!this.started || this.ended) return;
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnEvery) {
      this.spawnTimer = 0;
      this.spawnPipe();
    }
    this.birdVy += this.gravity * 60 * dt;
    this.birdY += this.birdVy * 60 * dt;

    for (const pipe of this.pipes) {
      pipe.x -= this.pipeSpeed * dt;
      if (!pipe.passed && pipe.x + this.pipeWidth < this.birdX - 24) {
        pipe.passed = true;
        this.score += 1;
        this.reward += 14 + Math.floor(this.score * 0.55);
        state.goals.flappyPipes += 1;
      }
      const hitX = this.birdX + 20 > pipe.x && this.birdX - 20 < pipe.x + this.pipeWidth;
      const hitY = this.birdY - 18 < pipe.gapTop || this.birdY + 18 > pipe.gapTop + this.pipeGap;
      if (hitX && hitY) {
        this.ended = true;
      }
    }
    this.pipes = this.pipes.filter((pipe) => pipe.x + this.pipeWidth > -40);

    if (this.birdY < 28 || this.birdY > canvas.height - 22) {
      this.ended = true;
    }

    if (this.ended) {
      finishRun("flappy", this.score * 34, this.reward, "Bird crashed");
    }
  },
  draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, "#7fd8ff");
    sky.addColorStop(0.56, "#55b7ff");
    sky.addColorStop(1, "#2d6bb5");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
    for (let i = 0; i < 8; i += 1) {
      const cx = 80 + i * 128;
      const cy = 90 + (i % 3) * 42;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.arc(cx + 26, cy + 3, 21, 0, Math.PI * 2);
      ctx.arc(cx - 22, cy + 5, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(26, 86, 149, 0.42)";
    ctx.fillRect(0, canvas.height - 132, canvas.width, 132);
    ctx.fillStyle = "rgba(22, 69, 122, 0.58)";
    for (let i = 0; i < 16; i += 1) {
      ctx.fillRect(i * 64, canvas.height - 124 + (i % 4) * 4, 40, 110);
    }
    ctx.fillStyle = "#299a52";
    ctx.fillRect(0, canvas.height - 20, canvas.width, 20);

    const previewPipes = this.started ? this.pipes : [
      { x: 540, gapTop: 180 },
      { x: 760, gapTop: 250 }
    ];

    for (const pipe of previewPipes) {
      ctx.fillStyle = "#2de3b3";
      ctx.fillRect(pipe.x, 0, this.pipeWidth, pipe.gapTop);
      ctx.fillRect(pipe.x, pipe.gapTop + this.pipeGap, this.pipeWidth, canvas.height - pipe.gapTop - this.pipeGap);
      ctx.fillStyle = "#1dbf93";
      ctx.fillRect(pipe.x - 4, pipe.gapTop - 14, this.pipeWidth + 8, 14);
      ctx.fillRect(pipe.x - 4, pipe.gapTop + this.pipeGap, this.pipeWidth + 8, 14);
    }

    ctx.save();
    ctx.translate(this.birdX, this.birdY);
    ctx.rotate(Math.max(-0.4, Math.min(0.45, this.birdVy * 0.055)));
    ctx.fillStyle = "#ffd447";
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff9f2a";
    ctx.beginPath();
    ctx.moveTo(14, -2);
    ctx.lineTo(26, 2);
    ctx.lineTo(14, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0a1118";
    ctx.beginPath();
    ctx.arc(5, -5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (!this.started) drawCenterText("Tap to Launch", "Space / click / up arrow to flap through gaps");
  }
};

const games = { crossy, breakout, flappy };

function drawBackgroundGrid(base, line) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function drawCenterText(title, subtitle) {
  ctx.fillStyle = "rgba(8, 17, 30, 0.78)";
  ctx.fillRect(canvas.width / 2 - 250, canvas.height / 2 - 80, 500, 136);
  ctx.strokeStyle = "rgba(255, 212, 71, 0.5)";
  ctx.lineWidth = 1;
  ctx.strokeRect(canvas.width / 2 - 250, canvas.height / 2 - 80, 500, 136);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f7fbff";
  ctx.font = "700 34px 'Chakra Petch', sans-serif";
  ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 6);
  ctx.font = "500 18px 'Chakra Petch', sans-serif";
  ctx.fillStyle = "#c9d8e8";
  ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 28);
}

function finishRun(gameId, score, reward, status) {
  const payout = Math.max(0, Math.round(reward + score * 0.08));
  state.tickets += payout;
  state.goals.ticketsEarned += payout;
  state.bests[gameId] = Math.max(state.bests[gameId], score);
  games[gameId].score = score;
  games[gameId].reward = payout;
  saveState();
  refreshUi();
  setStatus(status);
}

function setStatus(text) {
  statusValue.textContent = text;
  statusValue.classList.remove("status-run-live", "status-run-finish", "status-run-loss");
  const lower = text.toLowerCase();
  if (lower.includes("live") || lower.includes("serve")) {
    statusValue.classList.add("status-run-live");
  } else if (
    lower.includes("profit") ||
    lower.includes("closed") ||
    lower.includes("cleared") ||
    lower.includes("banked")
  ) {
    statusValue.classList.add("status-run-finish");
  } else if (
    lower.includes("liquidated") ||
    lower.includes("lost") ||
    lower.includes("wipeout") ||
    lower.includes("crashed") ||
    lower.includes("call")
  ) {
    statusValue.classList.add("status-run-loss");
  }
}

function refreshUi() {
  const game = games[state.activeGame];
  const difficulty = getDifficultyKey();
  ticketCount.textContent = state.tickets;
  scoreValue.textContent = Math.round(game.score || 0);
  rewardValue.textContent = Math.round(game.reward || 0);
  bestValue.textContent = Math.round(state.bests[state.activeGame] || 0);
  gameDescription.textContent = game.description;
  controlList.innerHTML = game.controls.map((item) => `<li>${item}</li>`).join("");
  goalCrossy.textContent = `${state.goals.crossyClears} / 5`;
  goalBreakout.textContent = `${state.goals.goldenBricks} / 30`;
  if (goalFlappy) goalFlappy.textContent = `${state.goals.flappyPipes} / 80`;
  goalWallet.textContent = `${state.goals.ticketsEarned} / 250`;
  pickerButtons.forEach((button) => {
    const active = button.dataset.game === state.activeGame;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  if (difficultySelect) difficultySelect.value = difficulty;
  renderUnlocks();
}

function renderUnlocks() {
  unlockGrid.innerHTML = "";
  unlockCatalog.forEach((item) => {
    const unlocked = state.unlocked.includes(item.id);
    const equipped = state.equipped[item.game] === item.id;
    const div = document.createElement("article");
    div.className = "unlock-item";
    div.innerHTML = `
      <img src="${ASSET_PATHS[item.asset]}" alt="">
      <div>
        <strong>${item.name}</strong>
        <p>${item.unlockText}</p>
        <button data-unlock="${item.id}" ${!unlocked && state.tickets < item.cost ? "disabled" : ""}>
          ${equipped ? "Equipped" : unlocked ? "Equip" : `Unlock ${item.cost}`}
        </button>
      </div>
    `;
    unlockGrid.appendChild(div);
  });
}

function handleUnlockClick(event) {
  const button = event.target.closest("[data-unlock]");
  if (!button) return;
  const item = unlockCatalog.find((entry) => entry.id === button.dataset.unlock);
  const unlocked = state.unlocked.includes(item.id);
  if (!unlocked) {
    if (state.tickets < item.cost) return;
    state.tickets -= item.cost;
    state.unlocked.push(item.id);
  }
  state.equipped[item.game] = item.id;
  saveState();
  refreshUi();
}

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!raw) return structuredClone(defaultState);
    return {
      ...structuredClone(defaultState),
      ...raw,
      bests: { ...defaultState.bests, ...(raw.bests || {}) },
      goals: { ...defaultState.goals, ...(raw.goals || {}) },
      equipped: { ...defaultState.equipped, ...(raw.equipped || {}) }
    };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function switchGame(gameId) {
  state.activeGame = gameId;
  saveState();
  refreshUi();
  setStatus("Ready");
}

function setDifficulty(level) {
  if (!DIFFICULTY_PRESETS[level]) return;
  state.difficulty = level;
  crossy.reset();
  breakout.reset();
  flappy.reset();
  saveState();
  refreshUi();
  setStatus(`Difficulty set: ${level.toUpperCase()}`);
}

function triggerAction(action) {
  if (action === "start") {
    games[state.activeGame].start();
    return;
  }
  if (state.activeGame === "crossy") {
    if (action === "up") crossy.move(0, -1);
    if (action === "down") crossy.move(0, 1);
    if (action === "left") crossy.move(-1, 0);
    if (action === "right") crossy.move(1, 0);
    return;
  }
  if (state.activeGame === "breakout") {
    if (action === "left") {
      breakout.paddle.x = Math.max(18, breakout.paddle.x - 38);
    }
    if (action === "right") {
      breakout.paddle.x = Math.min(canvas.width - breakout.paddle.width - 18, breakout.paddle.x + 38);
    }
  }
  if (state.activeGame === "flappy") {
    if (action === "up" || action === "start") {
      if (!flappy.started || flappy.ended) flappy.start();
      else flappy.flap();
    }
  }
}

function loadAssets() {
  return Promise.all(
    Object.entries(ASSET_PATHS).map(([key, path]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        images[key] = img;
        if (key === "frog" || key === "fox") images[key] = img;
        resolve();
      };
      img.src = path;
    }))
  );
}

pickerButtons.forEach((button) => {
  button.addEventListener("click", () => switchGame(button.dataset.game));
});
unlockGrid.addEventListener("click", handleUnlockClick);
if (difficultySelect) {
  difficultySelect.addEventListener("change", () => setDifficulty(difficultySelect.value));
}
touchControls.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  triggerAction(button.dataset.action);
});

let holdTimer = null;
function clearHoldTimer() {
  if (holdTimer) {
    clearInterval(holdTimer);
    holdTimer = null;
  }
}
touchControls.addEventListener("pointerdown", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (!["left", "right", "up", "down"].includes(action)) return;
  clearHoldTimer();
  holdTimer = setInterval(() => triggerAction(action), 110);
});
touchControls.addEventListener("pointerup", clearHoldTimer);
touchControls.addEventListener("pointerleave", clearHoldTimer);
touchControls.addEventListener("pointercancel", clearHoldTimer);

window.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.add(key);
  if (event.key === " ") {
    event.preventDefault();
    triggerAction("start");
  }
  if (state.activeGame === "crossy") {
    if (["ArrowUp", "w", "W"].includes(event.key)) triggerAction("up");
    if (["ArrowDown", "s", "S"].includes(event.key)) triggerAction("down");
    if (["ArrowLeft", "a", "A"].includes(event.key)) triggerAction("left");
    if (["ArrowRight", "d", "D"].includes(event.key)) triggerAction("right");
  }
  if (state.activeGame === "flappy") {
    if (["ArrowUp", "w", "W"].includes(event.key)) {
      event.preventDefault();
      triggerAction("up");
    }
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});
window.addEventListener("blur", clearHoldTimer);

function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.033);
  lastFrame = now;
  const game = games[state.activeGame];
  game.update(dt);
  game.draw();
  scoreValue.textContent = Math.round(game.score || 0);
  rewardValue.textContent = Math.round(game.reward || 0);
  bestValue.textContent = Math.round(state.bests[state.activeGame] || 0);
  requestAnimationFrame(frame);
}

crossy.reset();
breakout.reset();
flappy.reset();
refreshUi();
loadAssets().finally(() => requestAnimationFrame(frame));
