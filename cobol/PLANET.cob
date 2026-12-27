       IDENTIFICATION DIVISION.
       PROGRAM-ID. PLANET.
      *----------------------------------------------------------------
      * Every world, and every star, one CALL for each pixel of it.
      * Nothing here is a picture: seas, continents, ice, dunes, lava,
      * the bands of a gas giant and the boiling face of a sun are all
      * worked out from where the pixel is on the ball, with NOISE.
      * The page says which climate a world has (KIT-FLASH), its seed
      * (TINT-OWN), how many lights its cities show at night
      * (KIT-GLOW), and the colour of its house or its star (TINT).
      * cob3d's LIGHTING lights it by the star at the middle.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
          88 EXPOSURE-RANGE        VALUE 0.2 THRU 4.
       01 SEA-LEVEL                COMP-1 VALUE 0.5.
          88 SEA-LEVEL-RANGE       VALUE 0 THRU 1.
       01 CLOUD-COVER              COMP-1 VALUE 1.
          88 CLOUD-COVER-RANGE     VALUE 0 THRU 2.
       01 AIR-GLOW                 COMP-1 VALUE 1.
          88 AIR-GLOW-RANGE        VALUE 0 THRU 4.
       01 CITY-LIGHTS              COMP-1 VALUE 1.
          88 CITY-LIGHTS-RANGE     VALUE 0 THRU 4.
       01 SUN-HEAT                 COMP-1 VALUE 3.
          88 SUN-HEAT-RANGE        VALUE 0.5 THRU 12.
       01 EVEN-LIGHT               COMP-1 VALUE 1.
          88 EVEN-LIGHT-RANGE      VALUE 0 THRU 1.
       01 FINE-DETAIL              PIC S9(4) COMP-5 VALUE 4.
          88 FINE-DETAIL-RANGE     VALUE 1 THRU 6.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       COPY NOISEWS.
       01 CLIMATE-NO               PIC S9(4) COMP-5.
       01 PALETTE                  PIC S9(4) COMP-5.
       01 PX                       COMP-1.
       01 PY                       COMP-1.
       01 PZ                       COMP-1.
       01 HEIGHT                   COMP-1.
       01 WET                      COMP-1.
       01 SEA                      COMP-1.
       01 RISE                     COMP-1.
       01 DEEP                     COMP-1.
       01 LAT                      COMP-1.
       01 BAND                     COMP-1.
       01 CLOUD                    COMP-1.
       01 COVER                    COMP-1.
       01 LAND                     COMP-1.
       01 N-DOT-EYE                COMP-1.
       01 N-DOT-SUN                COMP-1.
       01 RIM                      COMP-1.
       01 NIGHT                    COMP-1.
       01 LUCK                     COMP-1.
       01 C                        COMP-1.
       01 S                        COMP-1.
       01 TO-X                     COMP-1.
       01 TO-Y                     COMP-1.
       01 TO-Z                     COMP-1.
       01 LONG-WAY                 COMP-1.
       01 AIR-R                    COMP-1.
       01 AIR-G                    COMP-1.
       01 AIR-B                    COMP-1.
       01 LOW-R                    COMP-1.
       01 LOW-G                    COMP-1.
       01 LOW-B                    COMP-1.
       01 HIGH-R                   COMP-1.
       01 HIGH-G                   COMP-1.
       01 HIGH-B                   COMP-1.
       01 STAR-AWAY                COMP-1.
       01 EVEN-UP                  COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY HANDED.
       COPY LIGHTS.
       COPY SPACE.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING KIT TINT ON-SHAPE
                                SHAPE-FACING CORNERS-OFF COLOR-OUT.
       MAIN-LINE.
           COMPUTE MAG = FUNCTION SQRT(FACING-X ** 2 + FACING-Y ** 2
                                      + FACING-Z ** 2) + 0.000001
           COMPUTE SN-X = FACING-X / MAG
           COMPUTE SN-Y = FACING-Y / MAG
           COMPUTE SN-Z = FACING-Z / MAG
           COMPUTE CLIMATE-NO = KIT-FLASH + 0.5
           COMPUTE NOISE-SEED = TINT-OWN * 61.7
           COMPUTE MAG = FUNCTION SQRT(ON-X ** 2 + ON-Y ** 2
                                      + ON-Z ** 2) + 0.000001
           COMPUTE PX = ON-X / MAG
           COMPUTE PY = ON-Y / MAG
           COMPUTE PZ = ON-Z / MAG
           COMPUTE LAT = FUNCTION ABS(PY)
           PERFORM FACE-THE-EYE-AND-SUN
           IF CLIMATE-NO = 20
               PERFORM BURN
               GOBACK
           END-IF
           MOVE 0 TO GLOW-R GLOW-G GLOW-B CLOUD LAND
           MOVE 1 TO OCCLUSION
           MOVE 0 TO METALNESS
           MOVE 0.85 TO ROUGHNESS
           MOVE FINE-DETAIL TO OCTAVES
           COMPUTE NOISE-X = PX * 2.1
           COMPUTE NOISE-Y = PY * 2.1
           COMPUTE NOISE-Z = PZ * 2.1
           PERFORM ROUGH-AT
           MOVE ROUGH TO HEIGHT
           EVALUATE CLIMATE-NO
               WHEN 1 MOVE SEA-LEVEL TO SEA
                      PERFORM GREEN-WORLD
               WHEN 2 COMPUTE SEA = SEA-LEVEL + 0.13
                      PERFORM GREEN-WORLD
               WHEN 3 COMPUTE SEA = SEA-LEVEL - 0.12
                      PERFORM JUNGLE-WORLD
               WHEN 4 COMPUTE SEA = SEA-LEVEL - 0.17
                      PERFORM STEPPE-WORLD
               WHEN 5 PERFORM DUNE-WORLD
               WHEN 6 PERFORM FROST-WORLD
               WHEN 7 PERFORM ROCK-WORLD
               WHEN 8 PERFORM ASH-WORLD
               WHEN 9 PERFORM ACID-WORLD
               WHEN OTHER PERFORM GAS-WORLD
           END-EVALUATE
           IF COVER > 0
               PERFORM LAY-THE-CLOUDS
           END-IF
           PERFORM LIGHT-THE-SURFACE
           PERFORM EVEN-THE-LIGHT
           PERFORM LIGHT-THE-CITIES
           PERFORM LIGHT-THE-AIR
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Which way is the eye, and which way the star, from here.
       FACE-THE-EYE-AND-SUN.
           COMPUTE TO-X = EYE-X - SPOT-X
           COMPUTE TO-Y = EYE-Y - SPOT-Y
           COMPUTE TO-Z = EYE-Z - SPOT-Z
           COMPUTE MAG = FUNCTION SQRT(TO-X ** 2 + TO-Y ** 2
                                      + TO-Z ** 2) + 0.000001
           COMPUTE N-DOT-EYE = (SN-X * TO-X + SN-Y * TO-Y
                             + SN-Z * TO-Z) / MAG
           COMPUTE TO-X = PLACE-X(1) - SPOT-X
           COMPUTE TO-Y = PLACE-Y(1) - SPOT-Y
           COMPUTE TO-Z = PLACE-Z(1) - SPOT-Z
           IF PLACE-KIND(1) < 1.5
               MOVE PLACE-X(1) TO TO-X
               MOVE PLACE-Y(1) TO TO-Y
               MOVE PLACE-Z(1) TO TO-Z
           END-IF
           COMPUTE MAG = FUNCTION SQRT(TO-X ** 2 + TO-Y ** 2
                                      + TO-Z ** 2) + 0.000001
           MOVE MAG TO STAR-AWAY
           COMPUTE N-DOT-SUN = (SN-X * TO-X + SN-Y * TO-Y
                             + SN-Z * TO-Z) / MAG.

      * A camera on a world far out lets in more light, as an eye
      * would: every world shows as if it were at 15 from its star.
       EVEN-THE-LIGHT.
           IF EVEN-LIGHT > 0 AND PLACE-KIND(1) > 1.5
               COMPUTE EVEN-UP = (STAR-AWAY ** 2 + 1) / 226
               COMPUTE EVEN-UP = FUNCTION MAX(0.5, FUNCTION MIN(9,
                               EVEN-UP))
               COMPUTE EVEN-UP = 1 + (EVEN-UP - 1) * EVEN-LIGHT
               COMPUTE SHADE-R = SHADE-R * EVEN-UP
               COMPUTE SHADE-G = SHADE-G * EVEN-UP
               COMPUTE SHADE-B = SHADE-B * EVEN-UP
           END-IF.

      * A star: a face that boils, darker cells between brighter, its
      * edge darker than its middle, as a real one is.
       BURN.
           MOVE 3 TO OCTAVES
           COMPUTE NOISE-X = PX * 5.5 + CLOCK * 0.05
           COMPUTE NOISE-Y = PY * 5.5
           COMPUTE NOISE-Z = PZ * 5.5 - CLOCK * 0.04
           PERFORM ROUGH-AT
           COMPUTE RIM = FUNCTION MAX(0, N-DOT-EYE) ** 0.5
           COMPUTE LUCK = (0.55 + ROUGH * 0.9) * (0.35 + 0.65 * RIM)
                        * SUN-HEAT
           COMPUTE OUT-R = TINT-R * LUCK + LUCK * 0.15
           COMPUTE OUT-G = TINT-G * LUCK + LUCK * 0.1
           COMPUTE OUT-B = TINT-B * LUCK + LUCK * 0.05.

      * Seas and continents: shallow water, deep water, beaches,
      * lowland, highland, snow on the peaks and ice at the poles.
       GREEN-WORLD.
           MOVE 0.02 TO LOW-R
           MOVE 0.1 TO LOW-G
           MOVE 0.03 TO LOW-B
           MOVE 0.16 TO HIGH-R
           MOVE 0.13 TO HIGH-G
           MOVE 0.07 TO HIGH-B
           PERFORM SEAS-AND-LAND
           PERFORM ICE-AT-THE-POLES
           MOVE 0.55 TO COVER.

       JUNGLE-WORLD.
           MOVE 0.015 TO LOW-R
           MOVE 0.07 TO LOW-G
           MOVE 0.012 TO LOW-B
           MOVE 0.06 TO HIGH-R
           MOVE 0.13 TO HIGH-G
           MOVE 0.03 TO HIGH-B
           PERFORM SEAS-AND-LAND
           MOVE 0.75 TO COVER.

       STEPPE-WORLD.
           MOVE 0.22 TO LOW-R
           MOVE 0.2 TO LOW-G
           MOVE 0.08 TO LOW-B
           MOVE 0.2 TO HIGH-R
           MOVE 0.13 TO HIGH-G
           MOVE 0.06 TO HIGH-B
           PERFORM SEAS-AND-LAND
           PERFORM ICE-AT-THE-POLES
           MOVE 0.35 TO COVER.

       SEAS-AND-LAND.
           IF HEIGHT < SEA
               COMPUTE DEEP = FUNCTION MIN(1, (SEA - HEIGHT) * 6)
               COMPUTE ALBEDO-R = 0.05 - DEEP * 0.032
               COMPUTE ALBEDO-G = 0.16 - DEEP * 0.09
               COMPUTE ALBEDO-B = 0.28 - DEEP * 0.12
               MOVE 0.1 TO ROUGHNESS
           ELSE
               MOVE 1 TO LAND
               COMPUTE RISE = FUNCTION MIN(1, (HEIGHT - SEA)
                            / (1.05 - SEA) * 2.2)
      *        How wet it is: a second noise, coarser.
               MOVE 2 TO OCTAVES
               COMPUTE NOISE-X = PX * 1.3 + 7.1
               COMPUTE NOISE-Y = PY * 1.3
               COMPUTE NOISE-Z = PZ * 1.3 - 3.3
               PERFORM ROUGH-AT
               COMPUTE WET = ROUGH
               COMPUTE ALBEDO-R = LOW-R + (HIGH-R - LOW-R) * RISE
                                + (1 - WET) * 0.14 * (1 - RISE)
               COMPUTE ALBEDO-G = LOW-G + (HIGH-G - LOW-G) * RISE
                                + (1 - WET) * 0.07 * (1 - RISE)
               COMPUTE ALBEDO-B = LOW-B + (HIGH-B - LOW-B) * RISE
                                + (1 - WET) * 0.02 * (1 - RISE)
               IF RISE < 0.04
                   COMPUTE ALBEDO-R = ALBEDO-R + (0.32 - ALBEDO-R)
                                    * (1 - RISE / 0.04)
                   COMPUTE ALBEDO-G = ALBEDO-G + (0.28 - ALBEDO-G)
                                    * (1 - RISE / 0.04)
                   COMPUTE ALBEDO-B = ALBEDO-B + (0.18 - ALBEDO-B)
                                    * (1 - RISE / 0.04)
               END-IF
               IF RISE > 0.8
                   COMPUTE DEEP = (RISE - 0.8) * 5
                   COMPUTE ALBEDO-R = ALBEDO-R + (0.75 - ALBEDO-R)
                                    * DEEP
                   COMPUTE ALBEDO-G = ALBEDO-G + (0.77 - ALBEDO-G)
                                    * DEEP
                   COMPUTE ALBEDO-B = ALBEDO-B + (0.8 - ALBEDO-B)
                                    * DEEP
               END-IF
           END-IF.

       ICE-AT-THE-POLES.
           COMPUTE DEEP = LAT + (HEIGHT - 0.5) * 0.25
           IF DEEP > 0.8
               COMPUTE DEEP = FUNCTION MIN(1, (DEEP - 0.8) * 12)
               COMPUTE ALBEDO-R = ALBEDO-R + (0.7 - ALBEDO-R) * DEEP
               COMPUTE ALBEDO-G = ALBEDO-G + (0.75 - ALBEDO-G) * DEEP
               COMPUTE ALBEDO-B = ALBEDO-B + (0.82 - ALBEDO-B) * DEEP
               COMPUTE ROUGHNESS = ROUGHNESS + (0.5 - ROUGHNESS) * DEEP
           END-IF.

      * Sand seas, combed into dunes by one wind, and dark rock where
      * the ground stands up out of them.
       DUNE-WORLD.
           COMPUTE BAND = FUNCTION SIN(PY * 34 + HEIGHT * 22
                        + PX * 6) * 0.5 + 0.5
           COMPUTE ALBEDO-R = 0.34 + HEIGHT * 0.12 - BAND * 0.06
           COMPUTE ALBEDO-G = 0.19 + HEIGHT * 0.08 - BAND * 0.04
           COMPUTE ALBEDO-B = 0.08 + HEIGHT * 0.03 - BAND * 0.02
           IF HEIGHT > 0.64
               COMPUTE DEEP = FUNCTION MIN(1, (HEIGHT - 0.64) * 8)
               COMPUTE ALBEDO-R = ALBEDO-R + (0.12 - ALBEDO-R) * DEEP
               COMPUTE ALBEDO-G = ALBEDO-G + (0.07 - ALBEDO-G) * DEEP
               COMPUTE ALBEDO-B = ALBEDO-B + (0.04 - ALBEDO-B) * DEEP
           END-IF
           MOVE 1 TO LAND
           MOVE 0.08 TO COVER.

      * Ice over dark water, cracked in long lines.
       FROST-WORLD.
           COMPUTE ALBEDO-R = 0.52 + HEIGHT * 0.2
           COMPUTE ALBEDO-G = 0.6 + HEIGHT * 0.18
           COMPUTE ALBEDO-B = 0.7 + HEIGHT * 0.12
           MOVE 0.35 TO ROUGHNESS
           MOVE 1 TO LAND
           IF HEIGHT < 0.34
               COMPUTE DEEP = FUNCTION MIN(1, (0.34 - HEIGHT) * 10)
               COMPUTE ALBEDO-R = ALBEDO-R + (0.01 - ALBEDO-R) * DEEP
               COMPUTE ALBEDO-G = ALBEDO-G + (0.03 - ALBEDO-G) * DEEP
               COMPUTE ALBEDO-B = ALBEDO-B + (0.06 - ALBEDO-B) * DEEP
               COMPUTE ROUGHNESS = 0.35 - DEEP * 0.25
           END-IF
           COMPUTE NOISE-X = PX * 7 + 1.5
           COMPUTE NOISE-Y = PY * 7
           COMPUTE NOISE-Z = PZ * 7
           PERFORM NOISE-AT
           IF FUNCTION ABS(NOISE - 0.5) < 0.03
               COMPUTE ALBEDO-R = ALBEDO-R * 0.35
               COMPUTE ALBEDO-G = ALBEDO-G * 0.5
               COMPUTE ALBEDO-B = ALBEDO-B * 0.62
           END-IF
           MOVE 0.3 TO COVER.

      * Bare stone: greys, darker hollows, and the rings of craters.
       ROCK-WORLD.
           COMPUTE ALBEDO-R = 0.12 + HEIGHT * 0.16
           COMPUTE ALBEDO-G = 0.115 + HEIGHT * 0.15
           COMPUTE ALBEDO-B = 0.11 + HEIGHT * 0.14
           COMPUTE NOISE-X = PX * 9
           COMPUTE NOISE-Y = PY * 9
           COMPUTE NOISE-Z = PZ * 9
           PERFORM NOISE-AT
           IF NOISE > 0.7
               COMPUTE DEEP = FUNCTION MIN(1, (NOISE - 0.7) * 8)
               IF DEEP < 0.35
                   COMPUTE ALBEDO-R = ALBEDO-R * 1.35
                   COMPUTE ALBEDO-G = ALBEDO-G * 1.35
                   COMPUTE ALBEDO-B = ALBEDO-B * 1.35
               ELSE
                   COMPUTE ALBEDO-R = ALBEDO-R * 0.6
                   COMPUTE ALBEDO-G = ALBEDO-G * 0.6
                   COMPUTE ALBEDO-B = ALBEDO-B * 0.6
               END-IF
           END-IF
           MOVE 1 TO LAND
           MOVE 0.95 TO ROUGHNESS
           MOVE 0 TO COVER.

      * Black glass, and lava where the crust is thinnest, glowing.
       ASH-WORLD.
           COMPUTE ALBEDO-R = 0.03 + HEIGHT * 0.03
           COMPUTE ALBEDO-G = 0.025 + HEIGHT * 0.02
           COMPUTE ALBEDO-B = 0.025 + HEIGHT * 0.02
           MOVE 0.55 TO ROUGHNESS
           COMPUTE DEEP = FUNCTION ABS(HEIGHT - 0.5)
           IF DEEP < 0.035
               COMPUTE DEEP = (1 - DEEP / 0.035) ** 2
               COMPUTE GLOW-R = 3.2 * DEEP
               COMPUTE GLOW-G = 0.75 * DEEP
               COMPUTE GLOW-B = 0.12 * DEEP
           END-IF
           IF HEIGHT < 0.32
               COMPUTE DEEP = FUNCTION MIN(1, (0.32 - HEIGHT) * 9)
               COMPUTE GLOW-R = GLOW-R + 1.4 * DEEP
               COMPUTE GLOW-G = GLOW-G + 0.25 * DEEP
               COMPUTE GLOW-B = GLOW-B + 0.03 * DEEP
           END-IF
           MOVE 1 TO LAND
           MOVE 0 TO COVER.

      * A sky of yellow acid, in bands, with nothing seen beneath it.
       ACID-WORLD.
           COMPUTE BAND = FUNCTION SIN(PY * 13 + HEIGHT * 6)
                        * 0.5 + 0.5
           COMPUTE ALBEDO-R = 0.3 + BAND * 0.16
           COMPUTE ALBEDO-G = 0.28 + BAND * 0.12
           COMPUTE ALBEDO-B = 0.05 + BAND * 0.03
           MOVE 0.7 TO ROUGHNESS
           MOVE 0 TO COVER.

      * Bands of storm, bent by the turbulence between them, and one
      * great spot. A world's seed picks its colours.
       GAS-WORLD.
           COMPUTE PALETTE = FUNCTION MOD(FUNCTION INTEGER(TINT-OWN
                           * 30), 3)
           EVALUATE PALETTE
               WHEN 0
                   MOVE 0.5 TO LOW-R
                   MOVE 0.38 TO LOW-G
                   MOVE 0.24 TO LOW-B
                   MOVE 0.3 TO HIGH-R
                   MOVE 0.15 TO HIGH-G
                   MOVE 0.07 TO HIGH-B
               WHEN 1
                   MOVE 0.18 TO LOW-R
                   MOVE 0.34 TO LOW-G
                   MOVE 0.5 TO LOW-B
                   MOVE 0.05 TO HIGH-R
                   MOVE 0.1 TO HIGH-G
                   MOVE 0.26 TO HIGH-B
               WHEN OTHER
                   MOVE 0.48 TO LOW-R
                   MOVE 0.3 TO LOW-G
                   MOVE 0.3 TO LOW-B
                   MOVE 0.22 TO HIGH-R
                   MOVE 0.1 TO HIGH-G
                   MOVE 0.16 TO HIGH-B
           END-EVALUATE
           COMPUTE BAND = FUNCTION SIN(PY * (9 + TINT-OWN * 6)
                        + (HEIGHT - 0.5) * 5) * 0.5 + 0.5
           COMPUTE BAND = BAND * 0.75 + FUNCTION SIN(PY * 31
                        + HEIGHT * 3) * 0.12 + 0.12
           COMPUTE ALBEDO-R = LOW-R + (HIGH-R - LOW-R) * BAND
           COMPUTE ALBEDO-G = LOW-G + (HIGH-G - LOW-G) * BAND
           COMPUTE ALBEDO-B = LOW-B + (HIGH-B - LOW-B) * BAND
      *    The spot, a little south, turning with the world.
           COMPUTE DEEP = FUNCTION SQRT((PX - 0.72) ** 2
                        + (PZ - 0.62) ** 2)
           COMPUTE DEEP = ((PY + 0.3) / 0.075) ** 2 + (DEEP / 0.2)
                        ** 2
           IF DEEP < 1
               COMPUTE DEEP = (1 - DEEP) ** 0.5
               COMPUTE ALBEDO-R = ALBEDO-R + (0.5 - ALBEDO-R) * DEEP
               COMPUTE ALBEDO-G = ALBEDO-G + (0.18 - ALBEDO-G) * DEEP
               COMPUTE ALBEDO-B = ALBEDO-B + (0.09 - ALBEDO-B) * DEEP
           END-IF
           MOVE 0.6 TO ROUGHNESS
           MOVE 0 TO COVER.

      * Clouds drift over the ground, turning a little faster than it.
       LAY-THE-CLOUDS.
           COMPUTE C = FUNCTION COS(CLOCK * 0.015)
           COMPUTE S = FUNCTION SIN(CLOCK * 0.015)
           MOVE 3 TO OCTAVES
           COMPUTE NOISE-X = (PX * C - PZ * S) * 2.8 + 11
           COMPUTE NOISE-Y = PY * 4.2
           COMPUTE NOISE-Z = (PX * S + PZ * C) * 2.8
           PERFORM ROUGH-AT
           COMPUTE CLOUD = (ROUGH - 1.08 + COVER * CLOUD-COVER) * 2.6
           COMPUTE CLOUD = FUNCTION MAX(0, FUNCTION MIN(1, CLOUD))
           COMPUTE ALBEDO-R = ALBEDO-R + (0.6 - ALBEDO-R) * CLOUD
           COMPUTE ALBEDO-G = ALBEDO-G + (0.62 - ALBEDO-G) * CLOUD
           COMPUTE ALBEDO-B = ALBEDO-B + (0.66 - ALBEDO-B) * CLOUD
           COMPUTE ROUGHNESS = ROUGHNESS + (0.9 - ROUGHNESS) * CLOUD
           COMPUTE GLOW-R = GLOW-R * (1 - CLOUD)
           COMPUTE GLOW-G = GLOW-G * (1 - CLOUD)
           COMPUTE GLOW-B = GLOW-B * (1 - CLOUD).

      * The night side of a peopled world: towns, in a scatter that
      * thickens with its people.
       LIGHT-THE-CITIES.
           IF KIT-GLOW > 0 AND LAND > 0 AND N-DOT-SUN < 0.1
               COMPUTE NIGHT = FUNCTION MIN(1, (0.1 - N-DOT-SUN) * 4)
               COMPUTE NOISE-X = PX * 46
               COMPUTE NOISE-Y = PY * 46
               COMPUTE NOISE-Z = PZ * 46
               PERFORM NOISE-AT
               COMPUTE LUCK = FUNCTION MAX(0, NOISE - 0.97
                            + KIT-GLOW * 0.03) * 7
               COMPUTE LUCK = FUNCTION MIN(1, LUCK) * NIGHT
                            * CITY-LIGHTS * (1 - CLOUD * 0.8)
               COMPUTE SHADE-R = SHADE-R + LUCK * 0.9
               COMPUTE SHADE-G = SHADE-G + LUCK * 0.55
               COMPUTE SHADE-B = SHADE-B + LUCK * 0.22
           END-IF.

      * The air, seen edge on: a thin glow round the lit side, in the
      * colour each climate's sky would be.
       LIGHT-THE-AIR.
           EVALUATE CLIMATE-NO
               WHEN 1 MOVE 0.3 TO AIR-R
                      MOVE 0.55 TO AIR-G
                      MOVE 1.2 TO AIR-B
               WHEN 2 MOVE 0.25 TO AIR-R
                      MOVE 0.5 TO AIR-G
                      MOVE 1.3 TO AIR-B
               WHEN 3 MOVE 0.35 TO AIR-R
                      MOVE 0.8 TO AIR-G
                      MOVE 0.6 TO AIR-B
               WHEN 4 MOVE 0.55 TO AIR-R
                      MOVE 0.6 TO AIR-G
                      MOVE 0.85 TO AIR-B
               WHEN 5 MOVE 0.9 TO AIR-R
                      MOVE 0.55 TO AIR-G
                      MOVE 0.3 TO AIR-B
               WHEN 6 MOVE 0.55 TO AIR-R
                      MOVE 0.8 TO AIR-G
                      MOVE 1.2 TO AIR-B
               WHEN 7 MOVE 0.03 TO AIR-R
                      MOVE 0.03 TO AIR-G
                      MOVE 0.03 TO AIR-B
               WHEN 8 MOVE 0.6 TO AIR-R
                      MOVE 0.2 TO AIR-G
                      MOVE 0.08 TO AIR-B
               WHEN 9 MOVE 0.8 TO AIR-R
                      MOVE 0.85 TO AIR-G
                      MOVE 0.2 TO AIR-B
               WHEN OTHER MOVE 0.5 TO AIR-R
                      MOVE 0.5 TO AIR-G
                      MOVE 0.62 TO AIR-B
           END-EVALUATE
           COMPUTE RIM = (1 - FUNCTION MAX(0, N-DOT-EYE)) ** 3.5
                       * (0.12 + FUNCTION MAX(0, N-DOT-SUN + 0.25))
                       * AIR-GLOW * FUNCTION MIN(1, LIGHTS-ON)
           COMPUTE SHADE-R = SHADE-R + AIR-R * RIM * STAR-R
           COMPUTE SHADE-G = SHADE-G + AIR-G * RIM * STAR-G
           COMPUTE SHADE-B = SHADE-B + AIR-B * RIM * STAR-B.

       COPY NOISE.
       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==.
