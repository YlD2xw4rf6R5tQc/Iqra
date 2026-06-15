let fireworksTimer = null;
let fireworksFadeTimer = null;

export function launchFireworks() {
  if (typeof confetti !== "function") return;
  if (fireworksTimer) window.clearInterval(fireworksTimer);
  if (fireworksFadeTimer) window.clearInterval(fireworksFadeTimer);

  const duration = 15 * 1e3;
  const animationEnd = Date.now() + duration;
  const defaults = {
    startVelocity: 30,
    spread: 360,
    ticks: 60,
    zIndex: 30,
  };

  fireworksTimer = window.setInterval(() => {
    const timeLeft = animationEnd - Date.now();
    if (timeLeft <= 0) {
      window.clearInterval(fireworksTimer);
      fireworksTimer = null;
      return;
    }
    const particleCount = 50 * (timeLeft / duration);
    confetti(Object.assign({}, defaults, {
      particleCount,
      origin: {
        x: randomInRange(0.1, 0.3),
        y: Math.random() - 0.2,
      },
    }));
    confetti(Object.assign({}, defaults, {
      particleCount,
      origin: {
        x: randomInRange(0.7, 0.9),
        y: Math.random() - 0.2,
      },
    }));
  }, 250);
}

export function fadeFireworks() {
  if (typeof confetti !== "function") {
    clearFireworks();
    return;
  }
  const hadFireworks = Boolean(fireworksTimer || fireworksFadeTimer);
  if (!hadFireworks) return;
  if (fireworksTimer) {
    window.clearInterval(fireworksTimer);
    fireworksTimer = null;
  }
  if (fireworksFadeTimer) window.clearInterval(fireworksFadeTimer);

  let steps = 3;
  fireworksFadeTimer = window.setInterval(() => {
    steps -= 1;
    if (steps < 0) {
      window.clearInterval(fireworksFadeTimer);
      fireworksFadeTimer = null;
      return;
    }
    confetti({
      particleCount: 10 + steps * 8,
      spread: 90,
      startVelocity: 12 + steps * 4,
      ticks: 35,
      origin: { x: 0.5, y: 0 },
      zIndex: 30,
    });
  }, 120);
}

export function clearFireworks() {
  if (fireworksTimer) {
    window.clearInterval(fireworksTimer);
    fireworksTimer = null;
  }
  if (fireworksFadeTimer) {
    window.clearInterval(fireworksFadeTimer);
    fireworksFadeTimer = null;
  }
}

function randomInRange(min, max) {
  return Math.random() * (max - min) + min;
}

