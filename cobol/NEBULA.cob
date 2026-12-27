       IDENTIFICATION DIVISION.
       PROGRAM-ID. NEBULA.
      *----------------------------------------------------------------
      * What is behind everything, one CALL for each pixel: the dark,
      * far stars, and clouds of dust lit in two colours, the way the
      * long-exposure plates of the old observatories showed them.
      * The page turns it with the camera, so that it stays still
      * while you turn round in front of it.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 DUST                     COMP-1 VALUE 0.5.
          88 DUST-RANGE            VALUE 0 THRU 3.
       01 FAR-STARS                COMP-1 VALUE 0.008.
          88 FAR-STARS-RANGE       VALUE 0 THRU 0.08.
       01 WARM-R                   COMP-1 VALUE 0.30.
       01 WARM-G                   COMP-1 VALUE 0.08.
       01 WARM-B                   COMP-1 VALUE 0.16.
       01 COLD-R                   COMP-1 VALUE 0.04.
       01 COLD-G                   COMP-1 VALUE 0.12.
       01 COLD-B                   COMP-1 VALUE 0.30.
       LOCAL-STORAGE SECTION.
       COPY NOISEWS.
       01 ACROSS                   COMP-1.
       01 UPWARD                   COMP-1.
       01 RAY-X                    COMP-1.
       01 RAY-Y                    COMP-1.
       01 RAY-Z                    COMP-1.
       01 MAG                      COMP-1.
       01 PX                       COMP-1.
       01 PY                       COMP-1.
       01 CLOUD-A                  COMP-1.
       01 CLOUD-B                  COMP-1.
       01 BELT                     COMP-1.
       01 CELL-X                   COMP-1.
       01 CELL-Y                   COMP-1.
       01 OFF-X                    COMP-1.
       01 OFF-Y                    COMP-1.
       01 LUCK                     COMP-1.
       01 STAR                     COMP-1.
       01 FLAT-U                   COMP-1.
       01 FLAT-V                   COMP-1.
       01 BIGGEST                  COMP-1.
       LINKAGE SECTION.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       COPY LOOK.
       COPY SPACE.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME PIXEL COLOR-OUT.
       PAINT-THE-DARK.
           COMPUTE PX = (PIXEL-X / SCREEN-W - 0.5) * VIEW-SPREAD
                      * VIEW-ASPECT
           COMPUTE PY = (PIXEL-Y / SCREEN-H - 0.5) * VIEW-SPREAD
           COMPUTE RAY-X = AHEAD-X + SIDE-X * PX + OVER-X * PY
           COMPUTE RAY-Y = AHEAD-Y + SIDE-Y * PX + OVER-Y * PY
           COMPUTE RAY-Z = AHEAD-Z + SIDE-Z * PX + OVER-Z * PY
           COMPUTE MAG = FUNCTION SQRT(RAY-X ** 2 + RAY-Y ** 2
                                      + RAY-Z ** 2)
           COMPUTE RAY-X = RAY-X / MAG
           COMPUTE RAY-Y = RAY-Y / MAG
           COMPUTE RAY-Z = RAY-Z / MAG
           MOVE 0.004 TO OUT-R
           MOVE 0.005 TO OUT-G
           MOVE 0.009 TO OUT-B
           PERFORM LIGHT-THE-DUST
           PERFORM PUT-IN-A-STAR
           GOBACK.

      * Two clouds, each a rough noise on the sphere of the sky, the
      * second finer, and a faint belt where the dust is thickest.
       LIGHT-THE-DUST.
           MOVE 3 TO OCTAVES
           MOVE 4.2 TO NOISE-SEED
           COMPUTE NOISE-X = RAY-X * 1.6
           COMPUTE NOISE-Y = RAY-Y * 1.6
           COMPUTE NOISE-Z = RAY-Z * 1.6
           PERFORM ROUGH-AT
           COMPUTE CLOUD-A = FUNCTION MAX(0, ROUGH - 0.45) * 2.2
           MOVE 9.7 TO NOISE-SEED
           COMPUTE NOISE-X = RAY-X * 2.7 + 5
           COMPUTE NOISE-Y = RAY-Y * 2.7
           COMPUTE NOISE-Z = RAY-Z * 2.7
           PERFORM ROUGH-AT
           COMPUTE CLOUD-B = FUNCTION MAX(0, ROUGH - 0.5) * 2.4
           COMPUTE BELT = FUNCTION EXP(0 - (RAY-Y + RAY-X * 0.35)
                        ** 2 * 9)
           COMPUTE CLOUD-A = (CLOUD-A ** 2 * 0.7 + BELT * 0.12) * DUST
           COMPUTE CLOUD-B = CLOUD-B ** 2 * DUST * (0.4 + BELT)
           COMPUTE OUT-R = OUT-R + WARM-R * CLOUD-A + COLD-R * CLOUD-B
           COMPUTE OUT-G = OUT-G + WARM-G * CLOUD-A + COLD-G * CLOUD-B
           COMPUTE OUT-B = OUT-B + WARM-B * CLOUD-A + COLD-B * CLOUD-B.

      * The sky is a cube: the face this ray points at is cut into
      * cells, and a few cells have a star, of a few colours.
       PUT-IN-A-STAR.
           COMPUTE BIGGEST = FUNCTION MAX(FUNCTION ABS(RAY-X),
                   FUNCTION MAX(FUNCTION ABS(RAY-Y),
                                FUNCTION ABS(RAY-Z)))
           EVALUATE TRUE
               WHEN FUNCTION ABS(RAY-X) = BIGGEST
                   COMPUTE FLAT-U = RAY-Y / BIGGEST
                   COMPUTE FLAT-V = RAY-Z / BIGGEST + 3
               WHEN FUNCTION ABS(RAY-Y) = BIGGEST
                   COMPUTE FLAT-U = RAY-X / BIGGEST + 7
                   COMPUTE FLAT-V = RAY-Z / BIGGEST
               WHEN OTHER
                   COMPUTE FLAT-U = RAY-X / BIGGEST - 5
                   COMPUTE FLAT-V = RAY-Y / BIGGEST + 11
           END-EVALUATE
           IF RAY-X < 0 AND FUNCTION ABS(RAY-X) = BIGGEST
               COMPUTE FLAT-V = FLAT-V + 20
           END-IF
           IF RAY-Y < 0 AND FUNCTION ABS(RAY-Y) = BIGGEST
               COMPUTE FLAT-V = FLAT-V + 40
           END-IF
           IF RAY-Z < 0 AND FUNCTION ABS(RAY-Z) = BIGGEST
               COMPUTE FLAT-V = FLAT-V + 60
           END-IF
           COMPUTE OFF-X = FLAT-U * 260
           COMPUTE OFF-Y = FLAT-V * 260
           COMPUTE CELL-X = FUNCTION INTEGER(OFF-X)
           COMPUTE CELL-Y = FUNCTION INTEGER(OFF-Y)
           COMPUTE LUCK = FUNCTION SIN(FUNCTION MOD(CELL-X, 1013)
                          * 12.9898 + FUNCTION MOD(CELL-Y, 997)
                          * 78.233) * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < FAR-STARS
               COMPUTE OFF-X = OFF-X - CELL-X - 0.5
               COMPUTE OFF-Y = OFF-Y - CELL-Y - 0.5
               COMPUTE STAR = FUNCTION MAX(0, 1 - (OFF-X * OFF-X
                            + OFF-Y * OFF-Y) * 5)
               COMPUTE STAR = STAR * STAR * (0.5 + LUCK / FAR-STARS)
                    * (0.75 + 0.25 * FUNCTION SIN(CLOCK * 1.7
                                                  + LUCK * 9000))
               COMPUTE LUCK = LUCK / FAR-STARS
               COMPUTE OUT-R = OUT-R + STAR * (1.1 + LUCK * 0.4)
               COMPUTE OUT-G = OUT-G + STAR * 1.15
               COMPUTE OUT-B = OUT-B + STAR * (1.5 - LUCK * 0.4)
           END-IF.

       COPY NOISE.
