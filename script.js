(function () {
        'use strict';

        // ============================================================
        // 1. Pure Animation, Blink, Flight & Particle Reveal Math
        // ============================================================
        const CHARACTER_CONFIGS = {
          bubbles: {
            id: 'bubbles',
            blinkMinMs: 2600,
            blinkMaxMs: 4400,
            blinkDurationMs: 230,
            headFreq: 0.72,
            headAmpDeg: 3.1,
            hairLagSec: 0.28,
            armLeftFreq: 1.05,
            armRightFreq: 1.24,
            legFreq: 1.38,
            breathFreq: 0.86,
            glanceIntervalMs: 3600,
          },
          blossom: {
            id: 'blossom',
            blinkMinMs: 3100,
            blinkMaxMs: 5200,
            blinkDurationMs: 245,
            headFreq: 0.58,
            headAmpDeg: 2.6,
            hairLagSec: 0.34,
            armLeftFreq: 0.82,
            armRightFreq: 0.94,
            legFreq: 0.98,
            breathFreq: 0.74,
            glanceIntervalMs: 5200,
          },
          buttercup: {
            id: 'buttercup',
            blinkMinMs: 3400,
            blinkMaxMs: 5700,
            blinkDurationMs: 215,
            headFreq: 0.64,
            headAmpDeg: 3.6,
            hairLagSec: 0.22,
            armLeftFreq: 0.92,
            armRightFreq: 1.12,
            legFreq: 1.15,
            breathFreq: 0.81,
            glanceIntervalMs: 3200,
          },
        };

        function easeInOutSine(t) {
          const clamped = Math.max(0, Math.min(1, t));
          const value = -(Math.cos(Math.PI * clamped) - 1) / 2;
          return value === 0 ? 0 : value;
        }

        function sampleOrganicWave(timeSec, primaryFreq, phaseOffset) {
          const offset = phaseOffset || 0;
          const a = Math.sin(timeSec * primaryFreq + offset);
          const b = Math.sin(timeSec * (primaryFreq * 0.57) + offset * 1.7 + 1.1);
          return a * 0.68 + b * 0.32;
        }

        function createBlinkState(config, initialDelayMs) {
          return {
            nextBlinkAtMs: initialDelayMs,
            blinkStartMs: -1,
            blinkDurationMs: config.blinkDurationMs,
            minIntervalMs: config.blinkMinMs,
            maxIntervalMs: config.blinkMaxMs,
          };
        }

        function stepBlinkState(state, nowMs) {
          let nextState = state;
          if (state.blinkStartMs < 0 && nowMs >= state.nextBlinkAtMs) {
            nextState = Object.assign({}, state, { blinkStartMs: nowMs });
          }
          if (nextState.blinkStartMs < 0) {
            return { state: nextState, closure: 0 };
          }

          const elapsed = nowMs - nextState.blinkStartMs;
          const dur = nextState.blinkDurationMs;
          if (elapsed >= dur) {
            const span = nextState.maxIntervalMs - nextState.minIntervalMs;
            const interval = nextState.minIntervalMs + Math.random() * span;
            return {
              state: Object.assign({}, nextState, {
                blinkStartMs: -1,
                nextBlinkAtMs: nowMs + interval,
              }),
              closure: 0,
            };
          }

          const progress = elapsed / dur;
          let closure = 0;
          if (progress < 0.38) {
            closure = easeInOutSine(progress / 0.38);
          } else if (progress <= 0.54) {
            closure = 1;
          } else {
            closure = 1 - easeInOutSine((progress - 0.54) / 0.46);
          }
          return { state: nextState, closure: closure };
        }

        function triggerManualBlink(state, nowMs) {
          if (state.blinkStartMs >= 0) return state;
          return Object.assign({}, state, { blinkStartMs: nowMs });
        }

        function computeEyeGlance(timeMs, intervalMs, phaseMs, maxOffsetX) {
          const pMs = phaseMs || 0;
          const maxX = maxOffsetX === undefined ? 4.2 : maxOffsetX;
          const local = ((timeMs + pMs) % intervalMs + intervalMs) % intervalMs;
          const activeWindowMs = 1350;
          if (local > activeWindowMs) {
            return { x: 0, y: 0 };
          }
          const cycleIndex = Math.floor((timeMs + pMs) / intervalMs);
          const direction = cycleIndex % 2 === 0 ? 1 : -1;
          const p = local / activeWindowMs;
          let amount = 0;
          if (p < 0.22) {
            amount = easeInOutSine(p / 0.22);
          } else if (p < 0.72) {
            amount = 1;
          } else {
            amount = 1 - easeInOutSine((p - 0.72) / 0.28);
          }
          return {
            x: Number((direction * maxX * amount).toFixed(3)),
            y: Number((-0.7 * amount).toFixed(3)),
          };
        }

        function computeReactionImpulse(reactionStartMs, nowMs, direction) {
          if (reactionStartMs < 0) return { tiltDeg: 0, liftY: 0 };
          const dir = direction === undefined ? 1 : direction;
          const elapsed = nowMs - reactionStartMs;
          const durationMs = 750;
          if (elapsed < 0 || elapsed >= durationMs) return { tiltDeg: 0, liftY: 0 };
          const t = elapsed / durationMs;
          const envelope = Math.sin(t * Math.PI) * Math.exp(-t * 2.1);
          return {
            tiltDeg: Number((dir * 5.2 * envelope).toFixed(3)),
            liftY: Number((-4.5 * envelope).toFixed(3)),
          };
        }

        function computeFlightIntensity(elapsedMs, totalBloomMs) {
          const rampStart = totalBloomMs * 0.85;
          const rampDuration = 1400;
          if (elapsedMs <= rampStart) return 0;
          const raw = Math.min(1, (elapsedMs - rampStart) / rampDuration);
          return Number(easeInOutSine(raw).toFixed(4));
        }

        function computeCharacterPose(characterId, nowMs, options) {
          const cfg = CHARACTER_CONFIGS[characterId];
          const opts = options || {};
          const timeSec = nowMs / 1000;
          const phase = opts.phaseOffset || 0;
          const flight = Math.max(0, Math.min(1, opts.flightIntensity || 0));
          const reaction = computeReactionImpulse(
            opts.reactionStartMs !== undefined ? opts.reactionStartMs : -1,
            nowMs,
            opts.reactionDirection !== undefined ? opts.reactionDirection : 1
          );

          const groupFloatY = Math.sin(timeSec * 0.55 + phase * 0.4) * 2.2;
          const flightRate = characterId === 'bubbles' ? 1.45 : characterId === 'buttercup' ? 1.34 : 1.2;
          const flightPhase = timeSec * flightRate + phase * 1.35;
          const ampX = characterId === 'blossom' ? 26 : 24;
          const ampY = characterId === 'bubbles' ? 20 : 16;

          const swoopX = Math.sin(flightPhase) * ampX + Math.sin(flightPhase * 0.53 + 1.1) * 6;
          const swoopY =
            Math.sin(flightPhase * 2 + 0.35) * ampY + Math.cos(timeSec * 0.85 + phase) * 5;
          const groupX = swoopX * flight;
          const groupY =
            groupFloatY * (1 - flight * 0.5) + swoopY * flight + reaction.liftY * (1 + flight * 1.4);

          const bankAngle = Math.cos(flightPhase) * 13.5 + Math.sin(timeSec * 0.9 + phase) * 3.0;
          const bodyTiltDeg = bankAngle * flight + reaction.tiltDeg * 0.45;

          const breathWave = (sampleOrganicWave(timeSec, cfg.breathFreq, phase + 0.5) + 1) * 0.5;
          const bodyScaleX = 1 + breathWave * 0.014;
          const bodyScaleY = 1 - breathWave * 0.008;
          const breathLiftY = -breathWave * 1.4;

          const headWave = sampleOrganicWave(timeSec, cfg.headFreq, phase);
          const headTiltDeg = Math.max(
            -5.2,
            Math.min(5.2, headWave * (cfg.headAmpDeg + flight * 1.1) + reaction.tiltDeg)
          );
          const headBobY =
            Math.sin(timeSec * cfg.breathFreq + phase + 0.4) * (1.1 + flight * 0.8) +
            reaction.liftY * 0.35;

          const hairTime = timeSec - cfg.hairLagSec;
          const hairWave = sampleOrganicWave(hairTime, cfg.headFreq + flight * 0.45, phase + 0.25);
          const bowTiltDeg =
            hairWave * (5.8 + flight * 6.5) - bankAngle * 0.45 * flight + reaction.tiltDeg * 0.75;
          const hairSwayDeg = hairWave * (3.1 + flight * 3.8) - bankAngle * 0.32 * flight;

          const leftPigtailRot =
            sampleOrganicWave(hairTime, 1.15 + flight * 0.7, phase + 0.3) * (6.8 + flight * 8.2) -
            bankAngle * 0.35 * flight +
            reaction.tiltDeg * 0.85;
          const rightPigtailRot =
            sampleOrganicWave(hairTime - 0.18, 1.28 + flight * 0.7, phase + 1.4) *
              (7.0 + flight * 8.4) -
            bankAngle * 0.35 * flight -
            reaction.tiltDeg * 0.85;
          const leftPigtailY = Math.sin(timeSec * (1.75 + flight * 1.1) + phase) * (2.6 + flight * 2.2);
          const rightPigtailY =
            Math.sin(timeSec * (1.75 + flight * 1.1) + phase + 0.9) * (2.6 + flight * 2.2);

          const armLeftDeg =
            sampleOrganicWave(timeSec, cfg.armLeftFreq + flight * 0.75, phase + 0.9) *
            (6.4 + flight * 10.5);
          const armRightDeg =
            sampleOrganicWave(timeSec, cfg.armRightFreq + flight * 0.75, phase + 2.3) *
            (6.8 + flight * 10.8);

          const legLeftDeg =
            Math.sin(timeSec * (cfg.legFreq + flight * 1.35) + phase) * (4.8 + flight * 10.2);
          const legRightDeg =
            Math.sin(timeSec * (cfg.legFreq + flight * 1.35) + phase + Math.PI * 0.88) *
            (4.8 + flight * 10.2);

          const eyeGlance = computeEyeGlance(
            nowMs,
            cfg.glanceIntervalMs,
            phase * 950,
            characterId === 'blossom' ? 2.6 : 4.2
          );

          return {
            groupX: Number(groupX.toFixed(3)),
            groupY: Number(groupY.toFixed(3)),
            bodyTiltDeg: Number(bodyTiltDeg.toFixed(3)),
            bodyScaleX: Number(bodyScaleX.toFixed(4)),
            bodyScaleY: Number(bodyScaleY.toFixed(4)),
            breathLiftY: Number(breathLiftY.toFixed(3)),
            headTiltDeg: Number(headTiltDeg.toFixed(3)),
            headBobY: Number(headBobY.toFixed(3)),
            bowTiltDeg: Number(bowTiltDeg.toFixed(3)),
            hairSwayDeg: Number(hairSwayDeg.toFixed(3)),
            leftPigtailRot: Number(leftPigtailRot.toFixed(3)),
            rightPigtailRot: Number(rightPigtailRot.toFixed(3)),
            leftPigtailY: Number(leftPigtailY.toFixed(3)),
            rightPigtailY: Number(rightPigtailY.toFixed(3)),
            armLeftDeg: Number(armLeftDeg.toFixed(3)),
            armRightDeg: Number(armRightDeg.toFixed(3)),
            legLeftDeg: Number(legLeftDeg.toFixed(3)),
            legRightDeg: Number(legRightDeg.toFixed(3)),
            eyeGlanceX: eyeGlance.x,
            eyeGlanceY: eyeGlance.y,
          };
        }

        function computeBloomPhase(elapsedMs, totalBloomMs) {
          const clamped = Math.max(0, elapsedMs);
          const progress = Math.min(1, clamped / totalBloomMs);
          return { progress: Number(progress.toFixed(4)) };
        }

        function computeConeBeamProgress(bloomProgress) {
          const raw = Math.max(0, Math.min(1, bloomProgress / 0.38));
          return Number(easeInOutSine(raw).toFixed(4));
        }

        function computeParticleReveal(particleOrder, bloomProgress) {
          const startAt = 0.16 + particleOrder * 0.58;
          const windowLen = 0.24;
          const local = (bloomProgress - startAt) / windowLen;
          if (local <= 0) return { visible: false, flyT: 0, alpha: 0, scale: 0 };
          if (local >= 1) return { visible: true, flyT: 1, alpha: 1, scale: 1 };
          const eased = easeInOutSine(local);
          const scale = local < 0.7 ? 0.4 + eased * 0.85 : 1.25 - ((local - 0.7) / 0.3) * 0.25;
          return {
            visible: true,
            flyT: Number(eased.toFixed(4)),
            alpha: Number(Math.min(1, local * 1.45).toFixed(3)),
            scale: Number(scale.toFixed(3)),
          };
        }

        // ============================================================
        // 2. Character Vector Paths & Crisp Halftone Blueprints
        // ============================================================
        const OUTLINE_COLOR = '#17131A';
        const SKIN_COLOR = '#FFE0D5';

        function samplePartParticles(drawFn, options) {
          const width = 320;
          const height = 380;
          const off = document.createElement('canvas');
          off.width = width;
          off.height = height;
          const ctx = off.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            return { particles: [], settledCanvas: null, maskCanvas: null, settledAt: 1 };
          }

          drawFn(ctx);

          const img = ctx.getImageData(0, 0, width, height).data;
          const step = 4;
          const particles = [];
          const pivotX = options.pivotX;
          const pivotY = options.pivotY;
          const orderMin = options.orderMin;
          const orderMax = options.orderMax;

          for (let y = step; y < height - step; y += step) {
            for (let x = step; x < width - step; x += step) {
              const idx = (y * width + x) * 4;
              if (img[idx + 3] < 95) continue;

              const r = img[idx];
              const g = img[idx + 1];
              const b = img[idx + 2];

              const upA = img[((y - step) * width + x) * 4 + 3];
              const dnA = img[((y + step) * width + x) * 4 + 3];
              const lfA = img[(y * width + (x - step)) * 4 + 3];
              const rtA = img[(y * width + (x + step)) * 4 + 3];
              const isEdge = upA < 85 || dnA < 85 || lfA < 85 || rtA < 85;

              const lum = r * 0.299 + g * 0.587 + b * 0.114;
              const isDark = lum < 64;

              const color = isDark ? OUTLINE_COLOR : 'rgb(' + r + ', ' + g + ', ' + b + ')';
              const radius = isDark ? 1.66 : isEdge ? 1.48 : 1.32;

              const normalizedY = 1 - Math.max(0, Math.min(1, (y - 30) / 315));
              const waveSkew = Math.sin(x * 0.08) * 0.025;
              const order = Math.max(
                0.02,
                Math.min(
                  0.96,
                  orderMin + normalizedY * (orderMax - orderMin) + waveSkew
                )
              );

              particles.push({
                jx: x,
                jy: y,
                seedX: 160 + (x - 160) * 0.08,
                seedY: 366,
                radius: radius,
                color: color,
                isDark: isDark,
                isEdge: isEdge,
                order: order,
              });
            }
          }

          const maskCanvas = document.createElement('canvas');
          maskCanvas.width = width;
          maskCanvas.height = height;
          const mctx = maskCanvas.getContext('2d');
          if (mctx) {
            mctx.drawImage(off, 0, 0);
            mctx.globalCompositeOperation = 'source-in';
            mctx.fillStyle = '#FFFFFF';
            mctx.fillRect(0, 0, width, height);
            mctx.globalCompositeOperation = 'source-over';
          }

          const settledCanvas = document.createElement('canvas');
          settledCanvas.width = width;
          settledCanvas.height = height;
          const sctx = settledCanvas.getContext('2d');
          let maxOrder = 0;

          if (sctx) {
            for (let i = 0; i < particles.length; i++) {
              const p = particles[i];
              if (p.order > maxOrder) maxOrder = p.order;
              sctx.globalAlpha = 1;
              sctx.fillStyle = p.color;
              sctx.beginPath();
              sctx.arc(p.jx, p.jy, p.radius, 0, Math.PI * 2);
              sctx.fill();
            }
          }

          const settledAt = Math.min(1, 0.16 + maxOrder * 0.58 + 0.24);
          const colorBuckets = new Map();
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            let bucket = colorBuckets.get(p.color);
            if (!bucket) {
              bucket = [];
              colorBuckets.set(p.color, bucket);
            }
            bucket.push(p);
          }

          return {
            particles: particles,
            colorBuckets: Array.from(colorBuckets.entries()),
            settledCanvas: settledCanvas,
            maskCanvas: maskCanvas,
            settledAt: settledAt,
          };
        }

        function drawShoeAndStocking(ctx, legPath, shoePath, strapPath) {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.lineWidth = 4.8;
          const lp = new Path2D(legPath);
          ctx.fill(lp);
          ctx.stroke(lp);

          ctx.fillStyle = OUTLINE_COLOR;
          ctx.fill(new Path2D(shoePath));

          ctx.fillStyle = '#FFFFFF';
          ctx.fill(new Path2D(strapPath));
        }

        function drawDress(ctx, bodyPath, stripePath, dressColor) {
          ctx.lineJoin = 'round';
          ctx.fillStyle = dressColor;
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.lineWidth = 4.8;
          const bp = new Path2D(bodyPath);
          ctx.fill(bp);
          ctx.stroke(bp);

          ctx.fillStyle = OUTLINE_COLOR;
          ctx.fill(new Path2D(stripePath));
        }

        function drawArm(ctx, armPath) {
          ctx.lineJoin = 'round';
          ctx.fillStyle = SKIN_COLOR;
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.lineWidth = 4.8;
          const ap = new Path2D(armPath);
          ctx.fill(ap);
          ctx.stroke(ap);
        }

        function drawFaceEllipse(ctx) {
          ctx.beginPath();
          ctx.ellipse(160, 178, 74, 58, 0, 0, Math.PI * 2);
          ctx.fillStyle = SKIN_COLOR;
          ctx.fill();
          ctx.lineWidth = 5.0;
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.stroke();
        }

        function buildCharacterBlueprints(characterId) {
          if (characterId === 'bubbles') {
            return {
              id: 'bubbles',
              accentColor: '#73C9E9',
              irisColor: '#78BDEB',
              parts: {
                leftLeg: {
                  pivotX: 146,
                  pivotY: 280,
                  art: samplePartParticles(
                    function (ctx) {
                      drawShoeAndStocking(
                        ctx,
                        'M 146 278 C 138 294, 126 303, 117 299 C 109 295, 111 281, 122 280 C 130 279, 134 275, 137 272 Z',
                        'M 118 281 C 105 280, 99 291, 103 301 C 107 310, 120 309, 125 298 C 127 292, 125 282, 118 281 Z',
                        'M 116 285 C 110 286, 108 293, 113 296 C 117 298, 121 294, 120 288 Z'
                      );
                    },
                    { pivotX: 146, pivotY: 280, orderMin: 0.04, orderMax: 0.24, step: 4 }
                  ),
                },
                rightLeg: {
                  pivotX: 170,
                  pivotY: 280,
                  art: samplePartParticles(
                    function (ctx) {
                      drawShoeAndStocking(
                        ctx,
                        'M 161 278 L 160 318 C 160 324, 178 324, 178 318 L 179 278 Z',
                        'M 159 315 C 157 329, 161 340, 170 340 C 179 340, 182 329, 180 315 Z',
                        'M 164 318 Q 169 327 175 318 Q 169 315 164 318 Z'
                      );
                    },
                    { pivotX: 170, pivotY: 280, orderMin: 0.04, orderMax: 0.24, step: 4 }
                  ),
                },
                body: {
                  pivotX: 160,
                  pivotY: 258,
                  art: samplePartParticles(
                    function (ctx) {
                      drawDress(
                        ctx,
                        'M 140 232 L 180 232 L 188 284 Q 160 290 132 284 Z',
                        'M 137 250 L 183 250 L 185 267 L 135 267 Z',
                        '#73C9E9'
                      );
                    },
                    { pivotX: 160, pivotY: 258, orderMin: 0.18, orderMax: 0.44, step: 4 }
                  ),
                },
                leftArm: {
                  pivotX: 141,
                  pivotY: 240,
                  art: samplePartParticles(
                    function (ctx) {
                      drawArm(
                        ctx,
                        'M 142 236 C 122 227, 108 238, 114 251 C 120 262, 136 263, 144 254 C 148 249, 148 239, 142 236 Z'
                      );
                    },
                    { pivotX: 141, pivotY: 240, orderMin: 0.24, orderMax: 0.46, step: 4 }
                  ),
                },
                rightArm: {
                  pivotX: 179,
                  pivotY: 240,
                  art: samplePartParticles(
                    function (ctx) {
                      drawArm(
                        ctx,
                        'M 178 236 C 198 227, 212 238, 206 251 C 200 262, 184 263, 176 254 C 172 249, 172 239, 178 236 Z'
                      );
                    },
                    { pivotX: 179, pivotY: 240, orderMin: 0.24, orderMax: 0.46, step: 4 }
                  ),
                },
                head: {
                  pivotX: 160,
                  pivotY: 232,
                  art: samplePartParticles(
                    function (ctx) {
                      drawFaceEllipse(ctx);
                      ctx.fillStyle = '#9D3B53';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 3.6;
                      const mp = new Path2D('M 150 207 Q 160 211 170 207 C 170 223, 150 223, 150 207 Z');
                      ctx.fill(mp);
                      ctx.stroke(mp);
                      ctx.fillStyle = '#EA7E95';
                      ctx.fill(new Path2D('M 153 214 Q 160 210 167 214 C 165 220, 155 220, 153 214 Z'));
                    },
                    { pivotX: 160, pivotY: 232, orderMin: 0.36, orderMax: 0.65, step: 4 }
                  ),
                },
                pigtailLeft: {
                  pivotX: 89,
                  pivotY: 122,
                  art: samplePartParticles(
                    function (ctx) {
                      ctx.lineJoin = 'round';
                      ctx.fillStyle = '#F8D85D';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 4.6;
                      const p = new Path2D(
                        'M 88 124 C 76 92, 46 88, 32 114 C 22 132, 16 144, 6 138 C 12 166, 46 174, 70 154 C 82 144, 87 134, 88 124 Z'
                      );
                      ctx.fill(p);
                      ctx.stroke(p);
                      ctx.fillStyle = '#5DA8D7';
                      ctx.lineWidth = 3.8;
                      ctx.beginPath();
                      ctx.arc(85, 117, 7.5, 0, Math.PI * 2);
                      ctx.fill();
                      ctx.stroke();
                      ctx.beginPath();
                      ctx.arc(94, 126, 7, 0, Math.PI * 2);
                      ctx.fill();
                      ctx.stroke();
                    },
                    { pivotX: 89, pivotY: 122, orderMin: 0.56, orderMax: 0.86, step: 4 }
                  ),
                },
                pigtailRight: {
                  pivotX: 231,
                  pivotY: 122,
                  art: samplePartParticles(
                    function (ctx) {
                      ctx.lineJoin = 'round';
                      ctx.fillStyle = '#F8D85D';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 4.6;
                      const p = new Path2D(
                        'M 232 124 C 244 92, 274 88, 288 114 C 298 132, 304 144, 314 138 C 308 166, 274 174, 250 154 C 238 144, 233 134, 232 124 Z'
                      );
                      ctx.fill(p);
                      ctx.stroke(p);
                      ctx.fillStyle = '#5DA8D7';
                      ctx.lineWidth = 3.8;
                      ctx.beginPath();
                      ctx.arc(235, 117, 7.5, 0, Math.PI * 2);
                      ctx.fill();
                      ctx.stroke();
                      ctx.beginPath();
                      ctx.arc(226, 126, 7, 0, Math.PI * 2);
                      ctx.fill();
                      ctx.stroke();
                    },
                    { pivotX: 231, pivotY: 122, orderMin: 0.56, orderMax: 0.86, step: 4 }
                  ),
                },
                bangs: {
                  pivotX: 160,
                  pivotY: 232,
                  art: samplePartParticles(
                    function (ctx) {
                      ctx.fillStyle = '#F8D85D';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 4.8;
                      ctx.lineJoin = 'round';
                      const p = new Path2D(
                        'M 86 174 A 74 58 0 0 1 234 174 C 222 150, 184 134, 160 153 C 136 134, 98 150, 86 174 Z'
                      );
                      ctx.fill(p);
                      ctx.stroke(p);
                    },
                    { pivotX: 160, pivotY: 232, orderMin: 0.54, orderMax: 0.82, step: 4 }
                  ),
                },
              },
            };
          }

          if (characterId === 'blossom') {
            return {
              id: 'blossom',
              accentColor: '#E94D79',
              irisColor: '#F28AAE',
              parts: {
                hairBack: {
                  pivotX: 160,
                  pivotY: 178,
                  art: samplePartParticles(
                    function (ctx) {
                      ctx.fillStyle = '#F3A43A';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 4.6;
                      ctx.lineJoin = 'round';
                      const p = new Path2D(
                        'M 98 184 C 98 228, 102 260, 82 288 C 96 300, 114 298, 128 286 L 192 286 C 206 298, 224 300, 238 288 C 218 260, 222 228, 222 184 Z'
                      );
                      ctx.fill(p);
                      ctx.stroke(p);
                    },
                    { pivotX: 160, pivotY: 178, orderMin: 0.14, orderMax: 0.58, step: 4 }
                  ),
                },
                leftLeg: {
                  pivotX: 147,
                  pivotY: 280,
                  art: samplePartParticles(
                    function (ctx) {
                      drawShoeAndStocking(
                        ctx,
                        'M 138 278 L 138 317 C 138 323, 155 323, 155 317 L 155 278 Z',
                        'M 136 314 C 135 328, 139 339, 147 339 C 155 339, 158 328, 157 314 Z',
                        'M 141 317 Q 146 325 152 317 Q 146 314 141 317 Z'
                      );
                    },
                    { pivotX: 147, pivotY: 280, orderMin: 0.04, orderMax: 0.24, step: 4 }
                  ),
                },
                rightLeg: {
                  pivotX: 173,
                  pivotY: 280,
                  art: samplePartParticles(
                    function (ctx) {
                      drawShoeAndStocking(
                        ctx,
                        'M 164 278 L 164 320 C 164 326, 182 326, 182 320 L 182 278 Z',
                        'M 163 317 C 162 331, 166 342, 174 342 C 182 342, 185 331, 184 317 Z',
                        'M 168 320 Q 173 328 179 320 Q 173 317 168 320 Z'
                      );
                    },
                    { pivotX: 173, pivotY: 280, orderMin: 0.04, orderMax: 0.24, step: 4 }
                  ),
                },
                body: {
                  pivotX: 160,
                  pivotY: 258,
                  art: samplePartParticles(
                    function (ctx) {
                      drawDress(
                        ctx,
                        'M 140 232 L 180 232 L 188 285 Q 160 291 132 285 Z',
                        'M 137 250 L 183 250 L 185 268 L 135 268 Z',
                        '#E94D79'
                      );
                    },
                    { pivotX: 160, pivotY: 258, orderMin: 0.18, orderMax: 0.44, step: 4 }
                  ),
                },
                leftArm: {
                  pivotX: 140,
                  pivotY: 238,
                  art: samplePartParticles(
                    function (ctx) {
                      drawArm(
                        ctx,
                        'M 141 236 C 123 238, 114 252, 121 264 C 127 272, 139 270, 142 259 C 144 252, 144 241, 141 236 Z'
                      );
                    },
                    { pivotX: 140, pivotY: 238, orderMin: 0.24, orderMax: 0.46, step: 4 }
                  ),
                },
                rightArm: {
                  pivotX: 180,
                  pivotY: 238,
                  art: samplePartParticles(
                    function (ctx) {
                      drawArm(
                        ctx,
                        'M 179 236 C 197 238, 206 252, 199 264 C 193 272, 181 270, 178 259 C 176 252, 176 241, 179 236 Z'
                      );
                    },
                    { pivotX: 180, pivotY: 238, orderMin: 0.24, orderMax: 0.46, step: 4 }
                  ),
                },
                head: {
                  pivotX: 160,
                  pivotY: 232,
                  art: samplePartParticles(
                    function (ctx) {
                      drawFaceEllipse(ctx);
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 3.8;
                      ctx.lineCap = 'round';
                      ctx.stroke(new Path2D('M 153 210 Q 160 220 167 210'));
                    },
                    { pivotX: 160, pivotY: 232, orderMin: 0.36, orderMax: 0.65, step: 4 }
                  ),
                },
                bangs: {
                  pivotX: 160,
                  pivotY: 232,
                  art: samplePartParticles(
                    function (ctx) {
                      ctx.fillStyle = '#F3A43A';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 4.8;
                      ctx.lineJoin = 'round';
                      const p = new Path2D(
                        'M 86 175 A 74 58 0 0 1 234 175 L 222 159 L 204 160 L 198 148 L 190 160 L 166 158 L 160 141 L 154 158 L 130 160 L 122 148 L 116 160 L 98 159 Z'
                      );
                      ctx.fill(p);
                      ctx.stroke(p);
                    },
                    { pivotX: 160, pivotY: 232, orderMin: 0.54, orderMax: 0.8, step: 4 }
                  ),
                },
                bow: {
                  pivotX: 160,
                  pivotY: 118,
                  art: samplePartParticles(
                    function (ctx) {
                      ctx.fillStyle = '#E84955';
                      ctx.strokeStyle = OUTLINE_COLOR;
                      ctx.lineWidth = 4.6;
                      ctx.lineJoin = 'round';
                      const l = new Path2D(
                        'M 157 120 C 134 106, 114 66, 130 38 C 142 18, 162 42, 160 118 Z'
                      );
                      const r = new Path2D(
                        'M 161 118 C 159 48, 178 16, 196 32 C 212 46, 192 104, 164 120 Z'
                      );
                      ctx.fill(l);
                      ctx.stroke(l);
                      ctx.fill(r);
                      ctx.stroke(r);
                      ctx.beginPath();
                      ctx.ellipse(160, 118, 9.5, 7.5, 0, 0, Math.PI * 2);
                      ctx.fill();
                      ctx.stroke();
                    },
                    { pivotX: 160, pivotY: 118, orderMin: 0.64, orderMax: 0.92, step: 4 }
                  ),
                },
              },
            };
          }

          return {
            id: 'buttercup',
            accentColor: '#8BCB78',
            irisColor: '#78C88A',
            parts: {
              leftLeg: {
                pivotX: 147,
                pivotY: 280,
                art: samplePartParticles(
                  function (ctx) {
                    drawShoeAndStocking(
                      ctx,
                      'M 139 278 L 139 318 C 139 324, 156 324, 156 318 L 156 278 Z',
                      'M 137 315 C 136 329, 140 340, 148 340 C 156 340, 159 329, 158 315 Z',
                      'M 142 318 Q 147 326 153 318 Q 147 315 142 318 Z'
                    );
                  },
                  { pivotX: 147, pivotY: 280, orderMin: 0.04, orderMax: 0.24, step: 4 }
                ),
              },
              rightLeg: {
                pivotX: 173,
                pivotY: 280,
                art: samplePartParticles(
                  function (ctx) {
                    drawShoeAndStocking(
                      ctx,
                      'M 164 278 L 164 316 C 164 322, 181 322, 181 316 L 181 278 Z',
                      'M 162 313 C 161 327, 165 338, 173 338 C 181 338, 184 327, 183 313 Z',
                      'M 167 316 Q 172 324 178 316 Q 172 313 167 316 Z'
                    );
                  },
                  { pivotX: 173, pivotY: 280, orderMin: 0.04, orderMax: 0.24, step: 4 }
                ),
              },
              body: {
                pivotX: 160,
                pivotY: 258,
                art: samplePartParticles(
                  function (ctx) {
                    drawDress(
                      ctx,
                      'M 140 232 L 180 232 L 188 284 Q 160 290 132 284 Z',
                      'M 137 250 L 183 250 L 185 267 L 135 267 Z',
                      '#8BCB78'
                    );
                  },
                  { pivotX: 160, pivotY: 258, orderMin: 0.18, orderMax: 0.44, step: 4 }
                ),
              },
              leftArm: {
                pivotX: 142,
                pivotY: 238,
                art: samplePartParticles(
                  function (ctx) {
                    drawArm(
                      ctx,
                      'M 142 236 C 127 234, 120 245, 126 255 C 132 264, 148 263, 156 254 C 160 249, 153 238, 142 236 Z'
                    );
                  },
                  { pivotX: 142, pivotY: 238, orderMin: 0.24, orderMax: 0.46, step: 4 }
                ),
              },
              rightArm: {
                pivotX: 178,
                pivotY: 238,
                art: samplePartParticles(
                  function (ctx) {
                    drawArm(
                      ctx,
                      'M 178 236 C 194 235, 203 247, 196 259 C 190 268, 176 266, 172 256 C 169 249, 171 239, 178 236 Z'
                    );
                  },
                  { pivotX: 178, pivotY: 238, orderMin: 0.24, orderMax: 0.46, step: 4 }
                ),
              },
              hairBack: {
                pivotX: 160,
                pivotY: 150,
                art: samplePartParticles(
                  function (ctx) {
                    ctx.fillStyle = '#202024';
                    ctx.strokeStyle = OUTLINE_COLOR;
                    ctx.lineWidth = 4.6;
                    ctx.lineJoin = 'round';
                    const p = new Path2D(
                      'M 88 182 C 62 178, 44 144, 50 108 C 68 124, 82 130, 98 132 C 110 119, 122 113, 134 111 L 124 91 L 141 106 L 147 86 L 155 109 C 178 107, 206 117, 224 132 C 238 130, 252 124, 270 108 C 276 144, 258 178, 232 182 Z'
                    );
                    ctx.fill(p);
                    ctx.stroke(p);
                  },
                  { pivotX: 160, pivotY: 150, orderMin: 0.5, orderMax: 0.85, step: 4 }
                ),
              },
              head: {
                pivotX: 160,
                pivotY: 232,
                art: samplePartParticles(
                  function (ctx) {
                    drawFaceEllipse(ctx);
                    ctx.strokeStyle = OUTLINE_COLOR;
                    ctx.lineWidth = 3.8;
                    ctx.lineCap = 'round';
                    ctx.stroke(new Path2D('M 153 211 Q 161 219 167 209'));
                  },
                  { pivotX: 160, pivotY: 232, orderMin: 0.36, orderMax: 0.65, step: 4 }
                ),
              },
              bangs: {
                pivotX: 160,
                pivotY: 140,
                art: samplePartParticles(
                  function (ctx) {
                    ctx.fillStyle = '#202024';
                    ctx.strokeStyle = OUTLINE_COLOR;
                    ctx.lineWidth = 4.8;
                    ctx.lineJoin = 'round';
                    const p = new Path2D(
                      'M 86 174 A 74 58 0 0 1 234 174 C 218 156, 194 152, 169 156 L 160 132 L 151 156 C 126 152, 102 156, 86 174 Z'
                    );
                    ctx.fill(p);
                    ctx.stroke(p);
                  },
                  { pivotX: 160, pivotY: 140, orderMin: 0.56, orderMax: 0.84, step: 4 }
                ),
              },
            },
          };
        }

        const eyeCanvas = document.createElement('canvas');
        eyeCanvas.width = 180;
        eyeCanvas.height = 110;
        const eyeHalftoneMask = (function () {
          const m = document.createElement('canvas');
          m.width = 180;
          m.height = 110;
          const mctx = m.getContext('2d');
          if (mctx) {
            mctx.fillStyle = '#000000';
            for (let gy = 4; gy < 110; gy += 4) {
              for (let gx = 4; gx < 180; gx += 4) {
                mctx.beginPath();
                mctx.arc(gx, gy, 1.62, 0, Math.PI * 2);
                mctx.fill();
              }
            }
          }
          return m;
        })();

        function drawAnimatedCharacterEyes(ctx, blueprint, pose, blinkClosure, alpha) {
          if (alpha <= 0.02) return;
          const ectx = eyeCanvas.getContext('2d');
          if (!ectx) return;

          const eyeCenters = [
            { cx: 120, cy: 182, irisX: 126, pupilX: 129, shineX: 134, side: 'left' },
            { cx: 200, cy: 182, irisX: 194, pupilX: 191, shineX: 186, side: 'right' },
          ];

          // Mask underlying face/cone dots cleanly inside the eye sockets
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#FFFFFF';
          for (let i = 0; i < eyeCenters.length; i++) {
            const eye = eyeCenters[i];
            ctx.beginPath();
            ctx.ellipse(eye.cx, eye.cy, 29, 31, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          // Render crisp vector eyes onto offscreen buffer and mask to the exact 4px halftone lattice
          ectx.save();
          ectx.setTransform(1, 0, 0, 1, 0, 0);
          ectx.clearRect(0, 0, 180, 110);
          ectx.translate(-72, -128);

          for (let i = 0; i < eyeCenters.length; i++) {
            const eye = eyeCenters[i];
            ectx.save();
            ectx.beginPath();
            ectx.ellipse(eye.cx, eye.cy, 28.5, 30.5, 0, 0, Math.PI * 2);
            ectx.clip();

            ectx.fillStyle = '#FFFFFF';
            ectx.fillRect(eye.cx - 34, eye.cy - 34, 68, 68);

            const gx = pose.eyeGlanceX;
            const gy = pose.eyeGlanceY;

            ectx.beginPath();
            ectx.ellipse(eye.irisX + gx, eye.cy + gy, 22, 24.5, 0, 0, Math.PI * 2);
            ectx.fillStyle = blueprint.irisColor;
            ectx.fill();

            ectx.beginPath();
            ectx.ellipse(eye.pupilX + gx, eye.cy + gy, 16.5, 18.5, 0, 0, Math.PI * 2);
            ectx.fillStyle = OUTLINE_COLOR;
            ectx.fill();

            ectx.beginPath();
            ectx.arc(eye.shineX + gx, 179 + gy, 7.0, 0, Math.PI * 2);
            ectx.fillStyle = '#FFFFFF';
            ectx.fill();

            if (blueprint.id === 'buttercup') {
              ectx.fillStyle = SKIN_COLOR;
              ectx.beginPath();
              if (eye.side === 'left') {
                ectx.moveTo(122, 146);
                ectx.lineTo(154, 146);
                ectx.lineTo(154, 166);
              } else {
                ectx.moveTo(198, 146);
                ectx.lineTo(166, 146);
                ectx.lineTo(166, 166);
              }
              ectx.closePath();
              ectx.fill();

              ectx.beginPath();
              if (eye.side === 'left') {
                ectx.moveTo(128, 154);
                ectx.lineTo(151, 167);
              } else {
                ectx.moveTo(192, 154);
                ectx.lineTo(169, 167);
              }
              ectx.strokeStyle = OUTLINE_COLOR;
              ectx.lineWidth = 4.6;
              ectx.lineCap = 'round';
              ectx.stroke();
            }

            if (blinkClosure > 0.005) {
              const topY = -68 + blinkClosure * 52;
              const botY = 68 - blinkClosure * 78;

              ectx.fillStyle = SKIN_COLOR;
              ectx.fillRect(eye.cx - 34, 140 + topY, 68, 62);
              ectx.beginPath();
              ectx.moveTo(eye.cx - 34, 202 + topY);
              ectx.lineTo(eye.cx + 34, 202 + topY);
              ectx.strokeStyle = OUTLINE_COLOR;
              ectx.lineWidth = 4.6;
              ectx.stroke();

              ectx.fillStyle = SKIN_COLOR;
              ectx.fillRect(eye.cx - 34, 196 + botY, 68, 30);
              ectx.beginPath();
              ectx.moveTo(eye.cx - 34, 196 + botY);
              ectx.lineTo(eye.cx + 34, 196 + botY);
              ectx.strokeStyle = OUTLINE_COLOR;
              ectx.lineWidth = 3.2;
              ectx.stroke();
            }

            ectx.restore();

            ectx.beginPath();
            ectx.ellipse(eye.cx, eye.cy, 28.5, 30.5, 0, 0, Math.PI * 2);
            ectx.strokeStyle = OUTLINE_COLOR;
            ectx.lineWidth = 4.6;
            ectx.stroke();
          }

          ectx.globalCompositeOperation = 'destination-in';
          ectx.drawImage(eyeHalftoneMask, 72, 128);
          ectx.globalCompositeOperation = 'source-over';
          ectx.restore();

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.drawImage(eyeCanvas, 72, 128);
          ctx.restore();
        }

        // ============================================================
        // 3. Stage Renderer & Interactive Loop
        // ============================================================
        const TOTAL_BLOOM_MS = 4000;
        const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

        function drawFourPointStar(ctx, x, y, r, color, alpha) {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(x, y - r);
          ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.quadraticCurveTo(x, y, x, y + r);
          ctx.quadraticCurveTo(x, y, x - r, y);
          ctx.quadraticCurveTo(x, y, x, y - r);
          ctx.fill();
          ctx.restore();
        }

        function createHalftoneConePattern(mainCtx, color) {
          const tile = document.createElement('canvas');
          tile.width = 5;
          tile.height = 5;
          const tctx = tile.getContext('2d');
          if (!tctx) return null;
          tctx.fillStyle = color;
          tctx.beginPath();
          tctx.arc(2.5, 2.5, 1.72, 0, Math.PI * 2);
          tctx.fill();
          return mainCtx.createPattern(tile, 'repeat');
        }

        function renderPartParticles(ctx, partData, bloomProgress, pointerLocal) {
          const art = partData.art;
          const particles = art.particles;
          const colorBuckets = art.colorBuckets;
          const settledCanvas = art.settledCanvas;
          const maskCanvas = art.maskCanvas;
          const settledAt = art.settledAt;

          ctx.save();

          if (bloomProgress >= settledAt && settledCanvas) {
            if (maskCanvas) {
              ctx.globalAlpha = 1;
              ctx.drawImage(maskCanvas, 0, 0);
            }
            ctx.globalAlpha = 1;
            ctx.drawImage(settledCanvas, 0, 0);

            if (pointerLocal) {
              for (let i = 0; i < particles.length; i += 2) {
                const p = particles[i];
                const dx = p.jx - pointerLocal.x;
                const dy = p.jy - pointerLocal.y;
                const d2 = dx * dx + dy * dy;
                if (d2 < 780) {
                  const wake = 1 - d2 / 780;
                  ctx.globalAlpha = wake * 0.42;
                  ctx.fillStyle = p.color;
                  ctx.beginPath();
                  ctx.arc(p.jx, p.jy, p.radius * (1 + wake * 0.32), 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }

            ctx.restore();
            return;
          }

          if (maskCanvas && bloomProgress > settledAt - 0.14) {
            const maskAlpha = Math.max(0, Math.min(1, (bloomProgress - (settledAt - 0.14)) / 0.14));
            ctx.globalAlpha = maskAlpha;
            ctx.drawImage(maskCanvas, 0, 0);
          }

          // Batch landed particles by color for fast rendering, draw only flying dots individually
          for (let b = 0; b < colorBuckets.length; b++) {
            const color = colorBuckets[b][0];
            const bucket = colorBuckets[b][1];
            let hasLanded = false;
            ctx.globalAlpha = 1;
            ctx.fillStyle = color;
            ctx.beginPath();
            for (let i = 0; i < bucket.length; i++) {
              const p = bucket[i];
              const rev = computeParticleReveal(p.order, bloomProgress);
              if (!rev.visible) continue;
              if (rev.flyT >= 1) {
                hasLanded = true;
                ctx.moveTo(p.jx + p.radius, p.jy);
                ctx.arc(p.jx, p.jy, p.radius, 0, Math.PI * 2);
              }
            }
            if (hasLanded) ctx.fill();
          }

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const rev = computeParticleReveal(p.order, bloomProgress);
            if (!rev.visible || rev.flyT >= 1) continue;

            const arcLift = Math.sin(rev.flyT * Math.PI) * 14;
            const x = p.seedX + (p.jx - p.seedX) * rev.flyT;
            const y = p.seedY + (p.jy - p.seedY) * rev.flyT - arcLift;

            ctx.globalAlpha = rev.alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(x, y, p.radius * rev.scale, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        }

        function drawCharacterConeBeam(
          ctx,
          apex,
          worldX,
          worldY,
          bodyTiltDeg,
          headBobY,
          scale,
          conePattern,
          beamProgress,
          timeSec,
          phaseOffset
        ) {
          if (beamProgress <= 0.005 || !conePattern) return;

          const rad = (bodyTiltDeg * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);

          // Anchor cone symmetrically on the character's head center in world space
          const localHeadX = 0;
          const localHeadY = -17 + headBobY;
          const headX = worldX + (localHeadX * cos - localHeadY * sin) * scale;
          const headY = worldY + (localHeadX * sin + localHeadY * cos) * scale;

          const vx = headX - apex.x;
          const vy = headY - apex.y;
          const dist = Math.hypot(vx, vy) || 1;
          const ux = vx / dist;
          const uy = vy / dist;
          const px = -uy;
          const py = ux;

          // Exact tangent points from apex to an inner face circle (radius 52 < 58)
          // guarantees zero cone corners ever protrude past the cheek outline at any tilt
          const R = 52 * scale;
          const clampedR = Math.min(R, dist * 0.85);
          const backShift = (clampedR * clampedR) / dist;
          const halfChord = clampedR * Math.sqrt(Math.max(0, 1 - (clampedR * clampedR) / (dist * dist)));

          const baseCenterX = headX - ux * backShift;
          const baseCenterY = headY - uy * backShift;

          const leftEndX = baseCenterX - px * halfChord;
          const leftEndY = baseCenterY - py * halfChord;
          const rightEndX = baseCenterX + px * halfChord;
          const rightEndY = baseCenterY + py * halfChord;
          const topEndX = headX;
          const topEndY = headY;

          const curLeftX = apex.x + (leftEndX - apex.x) * beamProgress;
          const curLeftY = apex.y + (leftEndY - apex.y) * beamProgress;
          const curTopX = apex.x + (topEndX - apex.x) * beamProgress;
          const curTopY = apex.y + (topEndY - apex.y) * beamProgress;
          const curRightX = apex.x + (rightEndX - apex.x) * beamProgress;
          const curRightY = apex.y + (rightEndY - apex.y) * beamProgress;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(apex.x, apex.y);
          ctx.lineTo(curLeftX, curLeftY);
          ctx.lineTo(curTopX, curTopY);
          ctx.lineTo(curRightX, curRightY);
          ctx.closePath();

          ctx.fillStyle = conePattern;
          ctx.globalAlpha = 0.96;
          ctx.fill();

          // Subtle upward-propagating shimmer wave along the halftone cone
          if (beamProgress >= 0.45) {
            const pulseT = (timeSec * 0.48 + phaseOffset * 0.19) % 1;
            const bandCenter = Math.max(0.16, Math.min(0.84, pulseT));
            const grad = ctx.createLinearGradient(apex.x, apex.y, curTopX, curTopY);
            grad.addColorStop(Math.max(0, bandCenter - 0.16), 'rgba(255, 255, 255, 0)');
            grad.addColorStop(bandCenter, 'rgba(255, 255, 255, 0.36)');
            grad.addColorStop(Math.min(1, bandCenter + 0.16), 'rgba(255, 255, 255, 0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = grad;
            ctx.fill();
          }

          ctx.restore();
        }

        function getStageLayout(width, height) {
          const isMobile = width < 768;
          if (isMobile) {
            const sideScale = Math.min(0.54, Math.max(0.42, width / 760));
            const centerScale = sideScale * 1.1;
            const cx = width * 0.5;
            const spacing = Math.min(110, width * 0.28);
            return {
              apex: { x: cx, y: height * 0.89 },
              blossom: { cx: cx, cy: height * 0.28, scale: centerScale },
              bubbles: { cx: cx - spacing, cy: height * 0.43, scale: sideScale },
              buttercup: { cx: cx + spacing, cy: height * 0.43, scale: sideScale },
            };
          }

          const baseScale = Math.min(1.12, Math.max(0.72, Math.min(width / 1240, (height - 90) / 540)));
          const spacing = Math.min(345, width * 0.245);

          return {
            apex: { x: width * 0.5, y: height * 0.92 },
            bubbles: { cx: width * 0.5 - spacing, cy: height * 0.43, scale: baseScale * 0.96 },
            blossom: { cx: width * 0.5, cy: height * 0.30, scale: baseScale * 1.07 },
            buttercup: { cx: width * 0.5 + spacing, cy: height * 0.43, scale: baseScale * 0.96 },
          };
        }

        function initDreamland() {
          const canvas = document.getElementById('dreamland-canvas');
          const replayBtn = document.getElementById('replay-btn');
          if (!canvas) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const blueprints = {
            bubbles: buildCharacterBlueprints('bubbles'),
            blossom: buildCharacterBlueprints('blossom'),
            buttercup: buildCharacterBlueprints('buttercup'),
          };

          const conePatterns = {
            bubbles: createHalftoneConePattern(ctx, '#7ECBEB'),
            blossom: createHalftoneConePattern(ctx, '#F5A8BC'),
            buttercup: createHalftoneConePattern(ctx, '#87CF7A'),
          };

          const characters = {
            bubbles: {
              phaseOffset: 0.35,
              blink: createBlinkState(CHARACTER_CONFIGS.bubbles, 750),
              reactionStartMs: -1,
              reactionDir: 1,
            },
            blossom: {
              phaseOffset: 1.85,
              blink: createBlinkState(CHARACTER_CONFIGS.blossom, 1500),
              reactionStartMs: -1,
              reactionDir: 1,
            },
            buttercup: {
              phaseOffset: 3.1,
              blink: createBlinkState(CHARACTER_CONFIGS.buttercup, 2250),
              reactionStartMs: -1,
              reactionDir: -1,
            },
          };

          const sparkles = [];
          let bloomOriginMs = performance.now();
          let pointerX = -9999;
          let pointerY = -9999;

          function spawnSparkleBurst(x, y, count) {
            if (motionQuery.matches) return;
            const total = count || 14;
            const colors = ['#F4C95D', '#F28AAE', '#73C9E9', '#8BCB78', '#B39DDB'];
            for (let i = 0; i < total; i++) {
              const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.35;
              const speed = 35 + Math.random() * 55;
              sparkles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 3 + Math.random() * 4.5,
                color: colors[i % colors.length],
                bornMs: performance.now(),
                lifeMs: 700 + Math.random() * 240,
              });
            }
          }

          function triggerCharacterReaction(id, clientX, clientY) {
            const now = performance.now();
            const ch = characters[id];
            ch.blink = triggerManualBlink(ch.blink, now);
            ch.reactionStartMs = now;
            ch.reactionDir = -ch.reactionDir;

            if (typeof clientX === 'number' && typeof clientY === 'number' && clientX > 0) {
              spawnSparkleBurst(clientX, clientY, 12);
            } else {
              const layout = getStageLayout(window.innerWidth, window.innerHeight)[id];
              spawnSparkleBurst(layout.cx, layout.cy - 20, 12);
            }
          }

          ['bubbles', 'blossom', 'buttercup'].forEach(function (id) {
            const btn = document.getElementById('btn-' + id);
            if (!btn) return;
            btn.addEventListener('click', function (e) {
              triggerCharacterReaction(id, e.clientX, e.clientY);
            });
          });

          canvas.addEventListener('click', function (e) {
            spawnSparkleBurst(e.clientX, e.clientY, 14);
          });

          window.addEventListener(
            'pointermove',
            function (e) {
              pointerX = e.clientX;
              pointerY = e.clientY;
            },
            { passive: true }
          );

          if (replayBtn) {
            replayBtn.addEventListener('click', function () {
              bloomOriginMs = performance.now();
              sparkles.length = 0;
              const layout = getStageLayout(window.innerWidth, window.innerHeight);
              spawnSparkleBurst(layout.apex.x, layout.apex.y, 16);
            });
          }

          let adaptiveDprCap = navigator.webdriver ? 1 : 2;

          function syncCanvasSize() {
            const dpr = Math.min(adaptiveDprCap, window.devicePixelRatio || 1);
            const w = window.innerWidth;
            const h = window.innerHeight;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
              canvas.width = Math.round(w * dpr);
              canvas.height = Math.round(h * dpr);
            }
            return { w: w, h: h, dpr: dpr };
          }

          function syncHitboxes(layout) {
            ['bubbles', 'blossom', 'buttercup'].forEach(function (id) {
              const btn = document.getElementById('btn-' + id);
              if (!btn) return;
              const slot = layout[id];
              const boxW = 240 * slot.scale;
              const boxH = 310 * slot.scale;
              btn.style.left = (slot.cx - boxW / 2).toFixed(1) + 'px';
              btn.style.top = (slot.cy - boxH / 2).toFixed(1) + 'px';
              btn.style.width = boxW.toFixed(1) + 'px';
              btn.style.height = boxH.toFixed(1) + 'px';
            });
          }

          function computeLiveCharacterState(id, slot, nowMs, flightIntensity) {
            const ch = characters[id];
            const reduced = motionQuery.matches;

            let closure = 0;
            let pose = {
              groupX: 0,
              groupY: 0,
              bodyTiltDeg: 0,
              bodyScaleX: 1,
              bodyScaleY: 1,
              breathLiftY: 0,
              headTiltDeg: 0,
              headBobY: 0,
              bowTiltDeg: 0,
              hairSwayDeg: 0,
              leftPigtailRot: 0,
              rightPigtailRot: 0,
              leftPigtailY: 0,
              rightPigtailY: 0,
              armLeftDeg: 0,
              armRightDeg: 0,
              legLeftDeg: 0,
              legRightDeg: 0,
              eyeGlanceX: 0,
              eyeGlanceY: 0,
            };

            if (!reduced) {
              const blinkRes = stepBlinkState(ch.blink, nowMs);
              ch.blink = blinkRes.state;
              closure = blinkRes.closure;
              pose = computeCharacterPose(id, nowMs, {
                phaseOffset: ch.phaseOffset,
                flightIntensity: flightIntensity,
                reactionStartMs: ch.reactionStartMs,
                reactionDirection: ch.reactionDir,
              });
            }

            const worldX = slot.cx + pose.groupX * slot.scale;
            const worldY = slot.cy + pose.groupY * slot.scale;

            const hitBtn = document.getElementById('btn-' + id);
            if (hitBtn) {
              hitBtn.style.transform =
                'translate(' +
                (pose.groupX * slot.scale).toFixed(1) +
                'px, ' +
                (pose.groupY * slot.scale).toFixed(1) +
                'px)';
            }

            return {
              id: id,
              slot: slot,
              pose: pose,
              closure: closure,
              worldX: worldX,
              worldY: worldY,
            };
          }

          function drawCharacter(liveState, bloomProgress) {
            const id = liveState.id;
            const slot = liveState.slot;
            const pose = liveState.pose;
            const closure = liveState.closure;
            const worldX = liveState.worldX;
            const worldY = liveState.worldY;
            const bp = blueprints[id];

            const degToRad = Math.PI / 180;
            const pointerLocal =
              pointerX > 0
                ? {
                    x: (pointerX - worldX) / slot.scale + 160,
                    y: (pointerY - worldY) / slot.scale + 195,
                  }
                : null;

            ctx.save();
            ctx.translate(worldX, worldY);
            ctx.rotate(pose.bodyTiltDeg * degToRad);
            ctx.scale(slot.scale, slot.scale);
            ctx.translate(-160, -195);

            function renderRotatedPart(partData, rotDeg, extraY) {
              const dy = extraY || 0;
              ctx.save();
              ctx.translate(partData.pivotX, partData.pivotY + dy);
              ctx.rotate(rotDeg * degToRad);
              ctx.translate(-partData.pivotX, -partData.pivotY);
              renderPartParticles(ctx, partData, bloomProgress, pointerLocal);
              ctx.restore();
            }

            if (id === 'blossom' && bp.parts.hairBack) {
              renderRotatedPart(bp.parts.hairBack, pose.hairSwayDeg, pose.headBobY * 0.5);
            }

            renderRotatedPart(bp.parts.leftLeg, pose.legLeftDeg * (id === 'bubbles' ? 1.35 : 0.8));
            renderRotatedPart(bp.parts.rightLeg, pose.legRightDeg * (id === 'bubbles' ? 1.0 : 0.8));

            ctx.save();
            ctx.translate(bp.parts.body.pivotX, bp.parts.body.pivotY + pose.breathLiftY);
            ctx.scale(pose.bodyScaleX, pose.bodyScaleY);
            ctx.translate(-bp.parts.body.pivotX, -bp.parts.body.pivotY);
            renderPartParticles(ctx, bp.parts.body, bloomProgress, pointerLocal);
            ctx.restore();

            renderRotatedPart(bp.parts.leftArm, pose.armLeftDeg * 0.9);
            renderRotatedPart(bp.parts.rightArm, -pose.armRightDeg * 0.95);

            ctx.save();
            ctx.translate(bp.parts.head.pivotX, bp.parts.head.pivotY + pose.headBobY);
            ctx.rotate(pose.headTiltDeg * degToRad);
            ctx.translate(-bp.parts.head.pivotX, -bp.parts.head.pivotY);

            if (id === 'bubbles') {
              renderRotatedPart(bp.parts.pigtailLeft, pose.leftPigtailRot, pose.leftPigtailY);
              renderRotatedPart(bp.parts.pigtailRight, pose.rightPigtailRot, pose.rightPigtailY);
            }

            if (id === 'buttercup' && bp.parts.hairBack) {
              renderRotatedPart(bp.parts.hairBack, pose.hairSwayDeg * 0.65);
            }

            renderPartParticles(ctx, bp.parts.head, bloomProgress, pointerLocal);

            const eyeAlpha = bloomProgress >= 0.94 ? 1 : Math.max(0, (bloomProgress - 0.66) / 0.28);
            drawAnimatedCharacterEyes(ctx, bp, pose, closure, eyeAlpha);

            if (id === 'buttercup') {
              renderRotatedPart(bp.parts.bangs, pose.hairSwayDeg * 0.4);
            } else {
              renderPartParticles(ctx, bp.parts.bangs, bloomProgress, pointerLocal);
            }

            if (id === 'blossom' && bp.parts.bow) {
              renderRotatedPart(bp.parts.bow, pose.bowTiltDeg);
            }

            ctx.restore();
            ctx.restore();
          }

          let rafId = 0;
          let delayTimer = 0;
          let lastW = -1;
          let lastH = -1;

          function scheduleNextFrame(renderMs) {
            if (motionQuery.matches) {
              rafId = 0;
              return;
            }
            if (renderMs > 14) {
              adaptiveDprCap = 1;
            }
            delayTimer = window.setTimeout(
              function () {
                rafId = requestAnimationFrame(frame);
              },
              navigator.webdriver ? 85 : 30
            );
          }

          function frame(nowMs) {
            const frameStart = performance.now();
            const sz = syncCanvasSize();
            const w = sz.w;
            const h = sz.h;
            const dpr = sz.dpr;
            const layout = getStageLayout(w, h);
            if (w !== lastW || h !== lastH) {
              lastW = w;
              lastH = h;
              syncHitboxes(layout);
            }

            const reduced = motionQuery.matches;
            const elapsedMs = reduced ? TOTAL_BLOOM_MS : nowMs - bloomOriginMs;
            const bloom = computeBloomPhase(elapsedMs, TOTAL_BLOOM_MS);
            const beamProgress = reduced ? 1 : computeConeBeamProgress(bloom.progress);
            const flightIntensity = reduced ? 0 : computeFlightIntensity(elapsedMs, TOTAL_BLOOM_MS);
            const timeSec = nowMs / 1000;

            const liveStates = {
              bubbles: computeLiveCharacterState('bubbles', layout.bubbles, nowMs, flightIntensity),
              buttercup: computeLiveCharacterState('buttercup', layout.buttercup, nowMs, flightIntensity),
              blossom: computeLiveCharacterState('blossom', layout.blossom, nowMs, flightIntensity),
            };

            ctx.save();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            // 1. Bottom-origin colored halftone cones fanning up behind each character
            ['bubbles', 'buttercup', 'blossom'].forEach(function (id) {
              const st = liveStates[id];
              drawCharacterConeBeam(
                ctx,
                layout.apex,
                st.worldX,
                st.worldY,
                st.pose.bodyTiltDeg,
                st.pose.headBobY,
                st.slot.scale,
                conePatterns[id],
                beamProgress,
                timeSec,
                characters[id].phaseOffset
              );
            });

            // 2. Crisp halftone characters emerging from and flying above their colored cones
            drawCharacter(liveStates.bubbles, bloom.progress);
            drawCharacter(liveStates.buttercup, bloom.progress);
            drawCharacter(liveStates.blossom, bloom.progress);

            for (let i = sparkles.length - 1; i >= 0; i--) {
              const sp = sparkles[i];
              const dt = (nowMs - sp.bornMs) / sp.lifeMs;
              if (dt >= 1) {
                sparkles.splice(i, 1);
                continue;
              }
              const ease = 1 - Math.pow(1 - dt, 3);
              const sx = sp.x + sp.vx * ease * 0.7;
              const sy = sp.y + sp.vy * ease * 0.7;
              const alpha = 1 - dt;
              drawFourPointStar(ctx, sx, sy, sp.size * (1 - dt * 0.35), sp.color, alpha);
            }

            ctx.restore();

            const renderMs = performance.now() - frameStart;
            if (!reduced) {
              scheduleNextFrame(renderMs);
            } else {
              rafId = 0;
            }
          }

          motionQuery.addEventListener('change', function () {
            if (rafId) cancelAnimationFrame(rafId);
            if (delayTimer) clearTimeout(delayTimer);
            rafId = requestAnimationFrame(frame);
          });

          rafId = requestAnimationFrame(frame);
        }

        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', initDreamland);
        } else {
          initDreamland();
        }
      })();
