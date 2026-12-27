       IDENTIFICATION DIVISION.
       PROGRAM-ID. BATTLE.
      *----------------------------------------------------------------
      * A battle, when two houses at war meet at a star. CALLed once on
      * the CPU with every ship and every world's guns there, in one
      * table, each on side 1 or side 2. Round by round, every gun of
      * every ship still flying picks a target on the other side, and
      * hits or misses: its aim against the target's dodge. A ward
      * takes its number off every shot that hits. What is left of each
      * ship goes back to the page, with a log of every shot, and the
      * page plays the log back in 3D.
      *
      * The dice are a Lehmer generator, so a battle with the same seed
      * is the same battle, in GnuCOBOL and in the browser.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays. They count from the next battle.
       01 ROUNDS                   PIC 99 VALUE 8.
          88 ROUNDS-RANGE          VALUE 1 THRU 30.
       01 FEWEST-CHANCE            PIC 99 VALUE 10.
          88 FEWEST-CHANCE-RANGE   VALUE 0 THRU 50.
       01 MOST-CHANCE              PIC 99 VALUE 95.
          88 MOST-CHANCE-RANGE     VALUE 50 THRU 99.
       01 GRAZE                    PIC 9 VALUE 1.
          88 GRAZE-RANGE           VALUE 0 THRU 5.
       LOCAL-STORAGE SECTION.
       01 ROUND-NO                 PIC 99 COMP-5.
       01 SHOOTER                  PIC S9(4) COMP-5.
       01 GUN                      PIC S9(4) COMP-5.
       01 TARGET-NO                PIC S9(4) COMP-5.
       01 STEP                     PIC S9(4) COMP-5.
       01 PICK                     PIC S9(4) COMP-5.
       01 ENEMIES                  PIC S9(4) COMP-5.
       01 STANDING-1               PIC S9(4) COMP-5.
       01 STANDING-2               PIC S9(4) COMP-5.
       01 FOE                      PIC 9 COMP-5.
       01 CHANCE                   PIC S9(4) COMP-5.
       01 ROLL                     PIC S9(4) COMP-5.
       01 HARM                     PIC S9(5) COMP-5.
       01 STOPPED                  PIC S9(5) COMP-5.
       LINKAGE SECTION.
       01 FIELD.
          05 SEED                  PIC S9(10) COMP-5.
          05 SHIP-COUNT            PIC S9(4) COMP-5.
          05 SHIP OCCURS 128 TIMES.
             10 SHIP-SIDE          PIC 9 COMP-5.
             10 SHIP-HP            PIC S9(5) COMP-5.
             10 SHIP-WARD          PIC S9(4) COMP-5.
             10 SHIP-GUNS          PIC S9(4) COMP-5.
             10 SHIP-DAMAGE        PIC S9(4) COMP-5.
             10 SHIP-PIERCE        PIC S9(4) COMP-5.
             10 SHIP-AIM           PIC S9(4) COMP-5.
             10 SHIP-DODGE         PIC S9(4) COMP-5.
             10 SHIP-UP            PIC 9 COMP-5.
             10 SHIP-KILLS         PIC S9(4) COMP-5.
      * The log: one row for each shot, for the page to play back.
       01 LOG.
          05 SHOT-COUNT            PIC S9(5) COMP-5.
          05 SHOT OCCURS 2000 TIMES.
             10 SHOT-ROUND         PIC 99 COMP-5.
             10 SHOT-FROM          PIC S9(4) COMP-5.
             10 SHOT-AT            PIC S9(4) COMP-5.
             10 SHOT-HARM          PIC S9(5) COMP-5.
             10 SHOT-OUTCOME       PIC 9 COMP-5.
                88 MISSED          VALUE 0.
                88 HIT             VALUE 1.
                88 STOPPED-BY-WARD VALUE 2.
                88 DESTROYED       VALUE 3.
          05 WINNER                PIC 9 COMP-5.
          05 ROUNDS-FOUGHT         PIC 99 COMP-5.
       PROCEDURE DIVISION USING FIELD LOG.
       FIGHT.
           MOVE 0 TO SHOT-COUNT WINNER ROUNDS-FOUGHT
           IF SEED < 1
               MOVE 1 TO SEED
           END-IF
           PERFORM VARYING SHOOTER FROM 1 BY 1
                   UNTIL SHOOTER > SHIP-COUNT
               MOVE 0 TO SHIP-KILLS(SHOOTER)
               IF SHIP-HP(SHOOTER) > 0
                   MOVE 1 TO SHIP-UP(SHOOTER)
               ELSE
                   MOVE 0 TO SHIP-UP(SHOOTER)
               END-IF
           END-PERFORM
           PERFORM COUNT-WHO-STANDS
           PERFORM VARYING ROUND-NO FROM 1 BY 1
                   UNTIL ROUND-NO > ROUNDS
                      OR STANDING-1 = 0 OR STANDING-2 = 0
               PERFORM ONE-ROUND
               MOVE ROUND-NO TO ROUNDS-FOUGHT
           END-PERFORM
           EVALUATE TRUE
               WHEN STANDING-1 > 0 AND STANDING-2 = 0
                   MOVE 1 TO WINNER
               WHEN STANDING-2 > 0 AND STANDING-1 = 0
                   MOVE 2 TO WINNER
               WHEN OTHER
                   MOVE 0 TO WINNER
           END-EVALUATE
           GOBACK.

      * Every ship that was up when the round began fires all its guns,
      * even one that is hit in the round: the round is all at once.
       ONE-ROUND.
           PERFORM VARYING SHOOTER FROM 1 BY 1
                   UNTIL SHOOTER > SHIP-COUNT
               IF SHIP-UP(SHOOTER) = 1 AND SHIP-GUNS(SHOOTER) > 0
                   PERFORM VARYING GUN FROM 1 BY 1
                           UNTIL GUN > SHIP-GUNS(SHOOTER)
                       PERFORM ONE-SHOT
                   END-PERFORM
               END-IF
           END-PERFORM
           PERFORM VARYING SHOOTER FROM 1 BY 1
                   UNTIL SHOOTER > SHIP-COUNT
               IF SHIP-HP(SHOOTER) < 1
                   MOVE 0 TO SHIP-UP(SHOOTER)
               END-IF
           END-PERFORM
           PERFORM COUNT-WHO-STANDS.

       ONE-SHOT.
           IF SHIP-SIDE(SHOOTER) = 1
               MOVE 2 TO FOE
           ELSE
               MOVE 1 TO FOE
           END-IF
           PERFORM COUNT-ENEMIES
           IF ENEMIES > 0
               PERFORM ROLL-THE-DICE
               COMPUTE PICK = FUNCTION MOD(SEED, ENEMIES) + 1
               PERFORM FIND-THE-TARGET
               COMPUTE CHANCE = SHIP-AIM(SHOOTER)
                              - SHIP-DODGE(TARGET-NO)
               IF CHANCE < FEWEST-CHANCE
                   MOVE FEWEST-CHANCE TO CHANCE
               END-IF
               IF CHANCE > MOST-CHANCE
                   MOVE MOST-CHANCE TO CHANCE
               END-IF
               PERFORM ROLL-THE-DICE
               COMPUTE ROLL = FUNCTION MOD(SEED, 100)
               IF ROLL < CHANCE
                   PERFORM LAND-IT
               ELSE
                   MOVE 0 TO HARM
                   PERFORM WRITE-THE-SHOT
                   IF SHOT-COUNT <= 2000
                       MOVE 0 TO SHOT-OUTCOME(SHOT-COUNT)
                   END-IF
               END-IF
           END-IF.

      * A hit: the ward takes its share, less what pierces it.
       LAND-IT.
           COMPUTE STOPPED = SHIP-WARD(TARGET-NO) - SHIP-PIERCE(SHOOTER)
           IF STOPPED < 0
               MOVE 0 TO STOPPED
           END-IF
           COMPUTE HARM = SHIP-DAMAGE(SHOOTER) - STOPPED
           IF HARM < 1
               MOVE 0 TO HARM
           END-IF
           IF HARM < GRAZE AND SHIP-DAMAGE(SHOOTER) > 0
               MOVE GRAZE TO HARM
           END-IF
           SUBTRACT HARM FROM SHIP-HP(TARGET-NO)
           PERFORM WRITE-THE-SHOT
           IF SHIP-HP(TARGET-NO) < 1 AND SHIP-HP(TARGET-NO) + HARM > 0
               ADD 1 TO SHIP-KILLS(SHOOTER)
               IF SHOT-COUNT <= 2000
                   MOVE 3 TO SHOT-OUTCOME(SHOT-COUNT)
               END-IF
           ELSE
               IF SHOT-COUNT <= 2000
                   IF STOPPED >= SHIP-DAMAGE(SHOOTER)
                       MOVE 2 TO SHOT-OUTCOME(SHOT-COUNT)
                   ELSE
                       MOVE 1 TO SHOT-OUTCOME(SHOT-COUNT)
                   END-IF
               END-IF
           END-IF.

       WRITE-THE-SHOT.
           IF SHOT-COUNT < 2000
               ADD 1 TO SHOT-COUNT
               MOVE ROUND-NO TO SHOT-ROUND(SHOT-COUNT)
               MOVE SHOOTER TO SHOT-FROM(SHOT-COUNT)
               MOVE TARGET-NO TO SHOT-AT(SHOT-COUNT)
               MOVE HARM TO SHOT-HARM(SHOT-COUNT)
           ELSE
               MOVE 2001 TO SHOT-COUNT
           END-IF.

      * The next number of the Lehmer generator: 16807 times the last,
      * modulo 2 to the 31 less 1.
       ROLL-THE-DICE.
           COMPUTE SEED = FUNCTION MOD(SEED * 16807, 2147483647).

       COUNT-ENEMIES.
           MOVE 0 TO ENEMIES
           PERFORM VARYING STEP FROM 1 BY 1 UNTIL STEP > SHIP-COUNT
               IF SHIP-SIDE(STEP) = FOE AND SHIP-HP(STEP) > 0
                   ADD 1 TO ENEMIES
               END-IF
           END-PERFORM.

       FIND-THE-TARGET.
           MOVE 0 TO TARGET-NO
           PERFORM VARYING STEP FROM 1 BY 1
                   UNTIL STEP > SHIP-COUNT OR PICK = 0
               IF SHIP-SIDE(STEP) = FOE AND SHIP-HP(STEP) > 0
                   SUBTRACT 1 FROM PICK
                   IF PICK = 0
                       MOVE STEP TO TARGET-NO
                   END-IF
               END-IF
           END-PERFORM.

       COUNT-WHO-STANDS.
           MOVE 0 TO STANDING-1 STANDING-2
           PERFORM VARYING STEP FROM 1 BY 1 UNTIL STEP > SHIP-COUNT
               IF SHIP-HP(STEP) > 0
                   IF SHIP-SIDE(STEP) = 1
                       ADD 1 TO STANDING-1
                   ELSE
                       ADD 1 TO STANDING-2
                   END-IF
               END-IF
           END-PERFORM.
