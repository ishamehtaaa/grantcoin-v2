import React, { useEffect, useRef, useState } from "react";
import "../styles/flappy-bonus.css";

const CANVAS_WIDTH = 560;
const CANVAS_HEIGHT = 280;

// Score thresholds from backend BONUS_GAME config
const SCORE_TIERS = [
  { threshold: 120, label: "LEGENDARY", multiplierDesc: "8× MAX PAYOUT", color: "#ff00ff" },
  { threshold: 90,  label: "INSANE",    multiplierDesc: "6× PAYOUT",     color: "#ff6a00" },
  { threshold: 60,  label: "ELITE",     multiplierDesc: "4× PAYOUT",     color: "#f0b429" },
  { threshold: 40,  label: "GREAT",     multiplierDesc: "3× PAYOUT",     color: "#00ff88" },
  { threshold: 20,  label: "GOOD",      multiplierDesc: "2× PAYOUT",     color: "#4fa3ff" },
  { threshold: 10,  label: "BASIC",     multiplierDesc: "1× PAYOUT",     color: "#8a8070" },
];

function getTierForScore(score) {
  for (const tier of SCORE_TIERS) {
    if (score >= tier.threshold) return tier;
  }
  return null;
}

function getNextTierForScore(score) {
  for (let i = SCORE_TIERS.length - 1; i >= 0; i--) {
    if (score < SCORE_TIERS[i].threshold) return SCORE_TIERS[i];
  }
  return null;
}

function getNearMissMsg(score) {
  const next = getNextTierForScore(score);
  const current = getTierForScore(score);
  if (!next) return { headline: "🏆 LEGENDARY SCORE!", body: "Maximum 8× payout unlocked. Claim your reward!", color: "#ff00ff" };
  const gap = next.threshold - score;
  if (gap <= 3) {
    return { headline: `😱 SO CLOSE! ${gap} more pipe${gap === 1 ? "" : "s"}!`, body: `The ${next.label} threshold (${next.threshold}) unlocks ${next.multiplierDesc}. VIP members get unlimited replays!`, color: next.color };
  }
  if (current) {
    return { headline: `${current.label} RUN! ${current.multiplierDesc}`, body: `Score ${next.threshold} to unlock ${next.multiplierDesc}. You were ${gap} away. VIP = unlimited retries!`, color: current.color };
  }
  return { headline: `Score: ${score}`, body: `Reach 10 pipes to earn your first bonus multiplier. VIP members get 10× base reward + unlimited replays!`, color: "#8a8070" };
}

export default function FlappyBonusGame({
  canPlay,
  processing,
  accent = "cyan",
  claimed = false,
  initialScore = 0,
  onClaimScore,
  baseReward = 250,
  vipTier,
  onVIP,
  canReplayRewards = false,
}) {
  const [runState, setRunState] = useState(claimed ? "submitted" : "idle");
  const [score, setScore] = useState(Number(initialScore) || 0);
  const [bestScore, setBestScore] = useState(Number(initialScore) || 0);
  const [runSeed, setRunSeed] = useState(0);
  const [runMode, setRunMode] = useState(claimed ? "practice" : "claim");
  const [milestone, setMilestone] = useState(null); // { text, color } flash during gameplay
  const canvasRef = useRef(null);
  const loopRef = useRef(null);
  const milestoneTimer = useRef(null);

  function stopRunLoop() {
    if (loopRef.current) { cancelAnimationFrame(loopRef.current); loopRef.current = null; }
  }
  useEffect(() => () => stopRunLoop(), []);

  useEffect(() => {
    const nextScore = Number(initialScore) || 0;
    setBestScore(prev => Math.max(prev, nextScore));
    if (claimed) {
      stopRunLoop();
      setRunState("submitted");
      setRunMode("practice");
      setScore(nextScore);
      return;
    }
    setRunMode("claim");
    setRunState("idle");
    setScore(nextScore);
  }, [claimed, initialScore]);

  function showMilestone(text, color) {
    clearTimeout(milestoneTimer.current);
    setMilestone({ text, color });
    milestoneTimer.current = setTimeout(() => setMilestone(null), 1800);
  }

  function startRun(mode = "claim") {
    const wantsClaimRun = mode === "claim";
    if ((wantsClaimRun && !canPlay) || processing) return;
    stopRunLoop();
    setScore(0);
    setMilestone(null);
    setRunMode(mode);
    setRunState("running");
    setRunSeed(v => v + 1);
  }

  async function claimRun() {
    if (runState !== "crashed" || typeof onClaimScore !== "function") return;
    const ok = await onClaimScore(score);
    if (ok) setRunState("submitted");
  }

  // ── Game loop ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (runState !== "running" || !canvasRef.current) return undefined;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const width = CANVAS_WIDTH;
    const height = CANVAS_HEIGHT;
    const gravity = 0.35;
    const flapPower = -5.8;
    const pipeWidth = 64;
    const pipeGap = 95;
    const pipeSpeed = 2.55;
    const spawnEvery = 95;
    const birdX = 120;

    let frame = 0;
    let alive = true;
    let localScore = 0;
    let birdY = height * 0.45;
    let velocityY = 0;
    const pipes = [];
    const milestonesShown = new Set();

    const MILESTONE_THRESHOLDS = [10, 20, 40, 60, 90, 120];

    const flap = () => { if (!alive) return; velocityY = flapPower; };
    const onKeyDown = e => { if (e.code === "Space") { e.preventDefault(); flap(); } };
    const onPointer = () => flap();
    window.addEventListener("keydown", onKeyDown);
    canvas.addEventListener("pointerdown", onPointer);

    function addPipe() {
      const minGapY = 48, maxGapY = height - pipeGap - 48;
      const gapY = minGapY + Math.random() * (maxGapY - minGapY);
      pipes.push({ x: width + 20, gapY, passed: false });
    }

    function drawBackground() {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, "#75D5FF"); grad.addColorStop(1, "#BEEBFF");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#EFF9FF";
      for (let i = 0; i < 5; i++) {
        const cx = ((frame * 0.4) + i * 150) % (width + 120) - 60;
        ctx.beginPath(); ctx.arc(cx, 52 + (i % 2) * 8, 22, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#9BEA7A"; ctx.fillRect(0, height - 26, width, 26);
      ctx.fillStyle = "#6DC95A";
      for (let x = 0; x < width; x += 18) ctx.fillRect((x - (frame % 18)), height - 26, 9, 8);
    }

    function drawBird() {
      ctx.save();
      ctx.translate(birdX, birdY);
      ctx.rotate(Math.max(-0.5, Math.min(0.8, velocityY * 0.05)));
      ctx.fillStyle = "#FFD34A";
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#FF9C2B";
      ctx.beginPath(); ctx.moveTo(9, -1); ctx.lineTo(18, 2); ctx.lineTo(9, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#111";
      ctx.beginPath(); ctx.arc(4, -4, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawPipe(pipe) {
      // Color pipes by proximity to milestone
      const isHot = MILESTONE_THRESHOLDS.includes(localScore + 1) && pipe.x < birdX + 200 && pipe.x > birdX;
      ctx.fillStyle = isHot ? "#FFD700" : "#65D04D";
      ctx.fillRect(pipe.x, 0, pipeWidth, pipe.gapY);
      ctx.fillRect(pipe.x, pipe.gapY + pipeGap, pipeWidth, height - pipe.gapY - pipeGap - 26);
      ctx.fillStyle = isHot ? "#FFA000" : "#4FA53C";
      ctx.fillRect(pipe.x - 3, pipe.gapY - 12, pipeWidth + 6, 12);
      ctx.fillRect(pipe.x - 3, pipe.gapY + pipeGap, pipeWidth + 6, 12);
      // Draw score badge on pipe if it's a milestone
      if (isHot) {
        ctx.fillStyle = "#FFD700";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${localScore + 1} BONUS!`, pipe.x + pipeWidth / 2, pipe.gapY - 18);
      }
    }

    function drawHUD() {
      // Score box
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(width - 90, 10, 80, 28);
      ctx.fillStyle = "#FFD34A";
      ctx.font = "bold 13px 'Share Tech Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(`SCORE ${localScore}`, width - 14, 29);

      // Next threshold indicator
      const nextT = MILESTONE_THRESHOLDS.find(t => t > localScore);
      if (nextT) {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(10, 10, 120, 22);
        ctx.fillStyle = "#aaa";
        ctx.font = "10px 'Share Tech Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(`NEXT BONUS: ${nextT} pipes`, 14, 25);
      }
    }

    function tick() {
      if (!alive) return;
      frame += 1;
      if (frame % spawnEvery === 0) addPipe();

      velocityY += gravity;
      birdY += velocityY;

      for (let i = pipes.length - 1; i >= 0; i--) {
        const pipe = pipes[i];
        pipe.x -= pipeSpeed;

        if (!pipe.passed && pipe.x + pipeWidth < birdX) {
          pipe.passed = true;
          localScore += 1;
          setScore(localScore);
          setBestScore(prev => Math.max(prev, localScore));

          // Milestone celebrations
          if (MILESTONE_THRESHOLDS.includes(localScore) && !milestonesShown.has(localScore)) {
            milestonesShown.add(localScore);
            const tier = getTierForScore(localScore);
            if (tier) showMilestone(`🎯 ${tier.label}! ${tier.multiplierDesc}`, tier.color);
          }
        }

        const hitX = birdX + 10 > pipe.x && birdX - 10 < pipe.x + pipeWidth;
        const hitY = birdY - 10 < pipe.gapY || birdY + 10 > pipe.gapY + pipeGap;
        if (hitX && hitY) alive = false;
        if (pipe.x + pipeWidth < -10) pipes.splice(i, 1);
      }

      if (birdY < 10 || birdY > height - 36) alive = false;

      drawBackground();
      pipes.forEach(drawPipe);
      drawBird();
      drawHUD();

      if (!alive) {
        setRunState("crashed");
        return;
      }
      loopRef.current = requestAnimationFrame(tick);
    }

    drawBackground(); drawBird();
    loopRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("pointerdown", onPointer);
      stopRunLoop();
    };
  }, [runState, runSeed]);

  const nearMiss = runState === "crashed" ? getNearMissMsg(score) : null;
  const currentTier = getTierForScore(score);
  const estimatedGTC = score > 0 ? (baseReward * (0.2 + Math.floor(SCORE_TIERS.filter(t => score >= t.threshold).length) * 0.06 + Math.min(score, 180) * 0.012)).toFixed(1) : "0";
  const vipEstimate = (parseFloat(estimatedGTC) * 10).toFixed(1);
  const isPracticeRun = runMode === "practice";

  return (
    <div className="flappy-wrap">
      {/* Canvas stage */}
      <div className="flappy-stage" style={{ position: "relative" }}>
        <canvas ref={canvasRef} className="flappy-canvas" width={CANVAS_WIDTH} height={CANVAS_HEIGHT} />

        {/* HUD overlay */}
        <div className="flappy-hud">
          <span>SCORE {score}</span>
          <span>BEST {bestScore}</span>
          <span style={{ color: runState === "running" ? "#00ff88" : "#8a8070" }}>
            {runState === "running" ? "🔴 LIVE" : runState.toUpperCase()}
          </span>
        </div>

        {/* Milestone flash */}
        {milestone && (
          <div className="flappy-milestone" style={{ color: milestone.color }}>
            {milestone.text}
          </div>
        )}

        {/* Idle overlay */}
        {runState === "idle" && (
          <div className="flappy-overlay">
            <div className="flappy-overlay-title">SKY SWERVE</div>
            <div className="flappy-overlay-sub">
              Click or press SPACE to flap · Crash = your score
              {canPlay ? " · Claim one run for GTC" : " · Practice endlessly"}
            </div>
            <div style={{ marginTop: "0.5rem", fontFamily: "var(--mono)", fontSize: "0.7rem", color: "var(--gold)" }}>
              Score 120 = 8× LEGENDARY payout
            </div>
          </div>
        )}

        {/* Crashed overlay — the key scam moment */}
        {runState === "crashed" && nearMiss && (
          <div className="flappy-crashed-overlay">
            <div className="crashed-score" style={{ color: nearMiss.color }}>{score}</div>
            <div className="crashed-headline" style={{ color: nearMiss.color }}>{nearMiss.headline}</div>
            <div className="crashed-body">{nearMiss.body}</div>
            {currentTier && !isPracticeRun && (
              <div className="crashed-reward-preview">
                You earned: <strong style={{ color: nearMiss.color }}>~{estimatedGTC} GTC</strong>
                {!vipTier && (
                  <span style={{ color: "var(--text-dim)", fontSize: "0.75em", display: "block" }}>
                    VIP would have earned: <strong style={{ color: "var(--gold)" }}>{vipEstimate} GTC</strong>
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Claimed overlay */}
        {runState === "submitted" && (
          <div className="flappy-overlay" style={{ background: "rgba(0,20,10,0.85)" }}>
            <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>✅</div>
            <div className="flappy-overlay-title" style={{ color: "var(--green)" }}>REWARD CLAIMED</div>
            <div className="flappy-overlay-sub">
              Score {score} · Check your wallet for GTC · {canReplayRewards ? "Start another reward run below" : "Practice mode stays open"}
            </div>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flappy-actions">
        {(runState === "idle" || runState === "crashed" || runState === "submitted") && canPlay && (
          <button className={`btn-buy btn-buy-${accent}`} onClick={startRun}
            disabled={!canPlay || processing || runState === "running"}>
            {runState === "running" ? "RUNNING..." : runState === "submitted" ? "CLAIMED RUN" : "▶ START CLAIM RUN"}
          </button>
        )}
        {(runState === "idle" || runState === "crashed" || runState === "submitted") && (
          <button className={`btn-buy btn-buy-${accent}`} onClick={() => startRun("practice")}
            disabled={processing || runState === "running"}>
            {runState === "submitted" ? "PRACTICE AGAIN" : "∞ ENDLESS MODE"}
          </button>
        )}
        {runState === "crashed" && (
          <button className={`btn-buy btn-buy-${accent}`} onClick={claimRun} disabled={processing || isPracticeRun}>
            {processing ? "CLAIMING..." : `CLAIM ${currentTier ? currentTier.multiplierDesc : "SCORE"} →`}
          </button>
        )}
      </div>

      {runState === "crashed" && isPracticeRun && (
        <div className="flappy-vip-nudge">
          Practice runs are endless and do not change today's reward. Start a claim run when you want to lock one score for GTC.
        </div>
      )}

      {/* Near-miss VIP upsell after crash */}
      {runState === "crashed" && !vipTier && !isPracticeRun && (
        <div className="flappy-vip-nudge">
          <strong style={{ color: "var(--gold)" }}>VIP members get unlimited replays.</strong> You only get one shot per day — VIPs retry until they hit LEGENDARY.
          <button className="offer-cta" style={{ marginTop: "0.45rem", display: "block" }} onClick={onVIP}>
            UNLOCK UNLIMITED REPLAYS — VIP
          </button>
        </div>
      )}

      {runState === "running" && (
        <div className="flappy-controls-hint">SPACE or click canvas to flap · Reach score 120 for max 8× reward</div>
      )}
    </div>
  );
}
