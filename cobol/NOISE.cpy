      * NOISE: smooth noise in three dimensions, for worlds, stars and
      * the dust between them. Each corner of a unit cube gets a number
      * from a hash of where it is (the fraction of a sine, as GPU
      * programs have long done it), and a point between them blends
      * the eight, eased so that no seam shows. COPY it at the end of
      * the PROCEDURE DIVISION, and COPY NOISEWS in LOCAL-STORAGE.
       NOISE-AT.
           COMPUTE N-IX = FUNCTION INTEGER(NOISE-X)
           COMPUTE N-IY = FUNCTION INTEGER(NOISE-Y)
           COMPUTE N-IZ = FUNCTION INTEGER(NOISE-Z)
           COMPUTE N-FX = NOISE-X - N-IX
           COMPUTE N-FY = NOISE-Y - N-IY
           COMPUTE N-FZ = NOISE-Z - N-IZ
           COMPUTE N-FX = N-FX * N-FX * (3 - 2 * N-FX)
           COMPUTE N-FY = N-FY * N-FY * (3 - 2 * N-FY)
           COMPUTE N-FZ = N-FZ * N-FZ * (3 - 2 * N-FZ)
           COMPUTE N-K = N-IX * 127.1 + N-IY * 311.7 + N-IZ * 74.7
                       + NOISE-SEED
           COMPUTE N-A = FUNCTION SIN(N-K) * 43758.5453
           COMPUTE N-B = FUNCTION SIN(N-K + 127.1) * 43758.5453
           COMPUTE N-C = FUNCTION SIN(N-K + 311.7) * 43758.5453
           COMPUTE N-D = FUNCTION SIN(N-K + 438.8) * 43758.5453
           COMPUTE N-E = FUNCTION SIN(N-K + 74.7) * 43758.5453
           COMPUTE N-F = FUNCTION SIN(N-K + 201.8) * 43758.5453
           COMPUTE N-G = FUNCTION SIN(N-K + 386.4) * 43758.5453
           COMPUTE N-H = FUNCTION SIN(N-K + 513.5) * 43758.5453
           COMPUTE N-A = N-A - FUNCTION INTEGER(N-A)
           COMPUTE N-B = N-B - FUNCTION INTEGER(N-B)
           COMPUTE N-C = N-C - FUNCTION INTEGER(N-C)
           COMPUTE N-D = N-D - FUNCTION INTEGER(N-D)
           COMPUTE N-E = N-E - FUNCTION INTEGER(N-E)
           COMPUTE N-F = N-F - FUNCTION INTEGER(N-F)
           COMPUTE N-G = N-G - FUNCTION INTEGER(N-G)
           COMPUTE N-H = N-H - FUNCTION INTEGER(N-H)
           COMPUTE N-A = N-A + (N-B - N-A) * N-FX
           COMPUTE N-C = N-C + (N-D - N-C) * N-FX
           COMPUTE N-E = N-E + (N-F - N-E) * N-FX
           COMPUTE N-G = N-G + (N-H - N-G) * N-FX
           COMPUTE N-A = N-A + (N-C - N-A) * N-FY
           COMPUTE N-E = N-E + (N-G - N-E) * N-FY
           COMPUTE NOISE = N-A + (N-E - N-A) * N-FZ.

      * Four octaves, or as many as OCTAVES says, added up.
       ROUGH-AT.
           MOVE NOISE-X TO N-SX
           MOVE NOISE-Y TO N-SY
           MOVE NOISE-Z TO N-SZ
           MOVE 0 TO N-SUM
           MOVE 0.5 TO N-LOUD
           MOVE 1 TO N-FINE
           PERFORM VARYING OCTAVE FROM 1 BY 1 UNTIL OCTAVE > OCTAVES
               COMPUTE NOISE-X = N-SX * N-FINE + OCTAVE * 3.1
               COMPUTE NOISE-Y = N-SY * N-FINE - OCTAVE * 1.7
               COMPUTE NOISE-Z = N-SZ * N-FINE + OCTAVE * 2.3
               PERFORM NOISE-AT
               COMPUTE N-SUM = N-SUM + NOISE * N-LOUD
               COMPUTE N-LOUD = N-LOUD * 0.5
               COMPUTE N-FINE = N-FINE * 2.03
           END-PERFORM
           COMPUTE ROUGH = N-SUM / (1 - N-LOUD * 2)
           MOVE N-SX TO NOISE-X
           MOVE N-SY TO NOISE-Y
           MOVE N-SZ TO NOISE-Z.
