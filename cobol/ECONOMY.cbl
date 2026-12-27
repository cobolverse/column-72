       IDENTIFICATION DIVISION.
       PROGRAM-ID. ECONOMY.
      *----------------------------------------------------------------
      * END OF DAY, for one colony. CALLed once a night for every world
      * of every house, on the CPU. The page says who lives there, how
      * much room they have, what the colony is told to put first and
      * what its house knows; ECONOMY says who farms, who works and who
      * studies, what that makes, and how many live there tomorrow.
      *
      * The same rules run every house's worlds, yours and theirs. You
      * can change them. YOUR-EDGE is there if you want an edge, and
      * nobody else's COBOL has one.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays. They count from the next night.
       01 TAX-RATE                 COMP-1 VALUE 0.5.
          88 TAX-RATE-RANGE        VALUE 0 THRU 3.
       01 GROWTH-PACE              COMP-1 VALUE 0.08.
          88 GROWTH-PACE-RANGE     VALUE 0 THRU 0.5.
       01 SETTLER-TRICKLE          COMP-1 VALUE 0.04.
          88 SETTLER-TRICKLE-RANGE VALUE 0 THRU 1.
       01 BASE-INDUSTRY            COMP-1 VALUE 1.
          88 BASE-INDUSTRY-RANGE   VALUE 0 THRU 20.
       01 VAT-FOOD                 COMP-1 VALUE 3.
          88 VAT-FOOD-RANGE        VALUE 0 THRU 20.
       01 MILL-BONUS               COMP-1 VALUE 0.5.
          88 MILL-BONUS-RANGE      VALUE 0 THRU 3.
       01 ARCHIVE-BONUS            COMP-1 VALUE 0.5.
          88 ARCHIVE-BONUS-RANGE   VALUE 0 THRU 3.
       01 EXCHANGE-CREDITS         COMP-1 VALUE 4.
          88 EXCHANGE-CREDITS-RANGE VALUE 0 THRU 40.
       01 BALANCED-WORKERS         COMP-1 VALUE 0.55.
          88 BALANCED-WORKERS-RANGE VALUE 0 THRU 1.
       01 STARVING-LOSS            COMP-1 VALUE 0.12.
          88 STARVING-LOSS-RANGE   VALUE 0 THRU 1.
       01 YOUR-EDGE                COMP-1 VALUE 1.
          88 YOUR-EDGE-RANGE       VALUE 0.5 THRU 5.
       LOCAL-STORAGE SECTION.
       01 PEOPLE                   PIC S9(5) COMP-5.
       01 LEFT-OVER                PIC S9(5) COMP-5.
       01 FED-BY-ONE               COMP-1.
       01 HUNGER                   COMP-1.
       01 EDGE                     COMP-1.
       01 CROWD                    COMP-1.
       LINKAGE SECTION.
      * The colony, as it was at the end of the day.
       01 COLONY.
          05 POP                   COMP-1.
          05 ROOM                  COMP-1.
          05 FOCUS                 PIC 9 COMP-5.
             88 FOOD-FIRST         VALUE 1.
             88 INDUSTRY-FIRST     VALUE 2.
             88 RESEARCH-FIRST     VALUE 3.
             88 BALANCED           VALUE 4.
          05 MINERALS              COMP-1.
          05 HAS-VATS              PIC 9 COMP-5.
          05 HAS-MILL              PIC 9 COMP-5.
          05 HAS-ARCHIVE           PIC 9 COMP-5.
          05 HAS-EXCHANGE          PIC 9 COMP-5.
          05 BUILDINGS-KEPT        COMP-1.
          05 IS-YOURS              PIC 9 COMP-5.
      *    What the house's granaries asked of each colony, and how
      *    short of food the house was last night (0 to 1).
          05 FOOD-WANTED           COMP-1.
          05 SHORTAGE              COMP-1.
      * What the house is good at, and what it knows.
       01 HOUSE-RATES.
          05 FOOD-RATE             COMP-1.
          05 INDUSTRY-RATE         COMP-1.
          05 RESEARCH-RATE         COMP-1.
          05 CREDIT-RATE           COMP-1.
          05 GROWTH-RATE           COMP-1.
          05 EATS                  PIC 9 COMP-5.
          05 FOOD-PER              COMP-1.
          05 INDUSTRY-PER          COMP-1.
          05 RESEARCH-PER          COMP-1.
          05 MINING                COMP-1.
          05 GROWTH-TECH           COMP-1.
      * What ECONOMY hands back.
       01 NIGHT.
          05 FARMERS               PIC 9(5) COMP-5.
          05 WORKERS               PIC 9(5) COMP-5.
          05 SCIENTISTS            PIC 9(5) COMP-5.
          05 FOOD-MADE             COMP-1.
          05 FOOD-EATEN            COMP-1.
          05 INDUSTRY              COMP-1.
          05 RESEARCH              COMP-1.
          05 CREDITS               COMP-1.
          05 NEW-POP               COMP-1.
       PROCEDURE DIVISION USING COLONY HOUSE-RATES NIGHT.
       END-OF-DAY.
           MOVE 1 TO EDGE
           IF IS-YOURS = 1
               MOVE YOUR-EDGE TO EDGE
           END-IF
           COMPUTE PEOPLE = FUNCTION INTEGER(POP)
           IF PEOPLE < 1 AND POP > 0
               MOVE 1 TO PEOPLE
           END-IF
           PERFORM SHARE-OUT-THE-WORK
           PERFORM COUNT-WHAT-WAS-MADE
           PERFORM GROW-OR-STARVE
           GOBACK.

      * Enough farmers to feed the colony and send the granaries what
      * they asked for; the rest go where FOCUS says.
       SHARE-OUT-THE-WORK.
           MOVE 0 TO FARMERS WORKERS SCIENTISTS
           COMPUTE FED-BY-ONE = FOOD-PER * FOOD-RATE
           IF FED-BY-ONE > 0
               IF FOOD-FIRST
                   MOVE PEOPLE TO FARMERS
               ELSE
                   COMPUTE HUNGER = POP * EATS + FOOD-WANTED
                                  - HAS-VATS * VAT-FOOD * FOOD-RATE
                   IF HUNGER > 0
                       COMPUTE FARMERS = FUNCTION INTEGER(HUNGER
                                       / FED-BY-ONE + 0.999)
                   END-IF
               END-IF
           END-IF
           IF FARMERS > PEOPLE
               MOVE PEOPLE TO FARMERS
           END-IF
           COMPUTE LEFT-OVER = PEOPLE - FARMERS
           EVALUATE TRUE
               WHEN RESEARCH-FIRST
                   MOVE LEFT-OVER TO SCIENTISTS
               WHEN BALANCED
                   COMPUTE WORKERS = FUNCTION INTEGER(LEFT-OVER
                                   * BALANCED-WORKERS + 0.5)
                   COMPUTE SCIENTISTS = LEFT-OVER - WORKERS
               WHEN OTHER
                   MOVE LEFT-OVER TO WORKERS
           END-EVALUATE.

       COUNT-WHAT-WAS-MADE.
           COMPUTE FOOD-MADE = FARMERS * FED-BY-ONE
                             + HAS-VATS * VAT-FOOD * FOOD-RATE
           COMPUTE FOOD-EATEN = POP * EATS
           COMPUTE INDUSTRY = (WORKERS * INDUSTRY-PER * MINERALS
                            * MINING + BASE-INDUSTRY) * INDUSTRY-RATE
                            * (1 + HAS-MILL * MILL-BONUS) * EDGE
           COMPUTE RESEARCH = SCIENTISTS * RESEARCH-PER * RESEARCH-RATE
                            * (1 + HAS-ARCHIVE * ARCHIVE-BONUS) * EDGE
           COMPUTE CREDITS = (POP * TAX-RATE + HAS-EXCHANGE
                           * EXCHANGE-CREDITS) * CREDIT-RATE * EDGE
                           - BUILDINGS-KEPT.

      * People come to a world with room, and fewer as it fills. A
      * hungry house loses some of every colony; a world that has
      * lost room loses the people it can no longer hold.
       GROW-OR-STARVE.
           MOVE POP TO NEW-POP
           IF SHORTAGE > 0
               COMPUTE NEW-POP = POP - POP * SHORTAGE * STARVING-LOSS
           ELSE
               IF POP < ROOM
                   COMPUTE CROWD = 1 - POP / ROOM
                   COMPUTE NEW-POP = POP + POP * CROWD * GROWTH-PACE
                                   * GROWTH-RATE * GROWTH-TECH
                                   + SETTLER-TRICKLE
                   IF NEW-POP > ROOM
                       MOVE ROOM TO NEW-POP
                   END-IF
               ELSE
                   COMPUTE NEW-POP = POP - (POP - ROOM) * 0.2
               END-IF
           END-IF
           IF NEW-POP < 0.3
               MOVE 0.3 TO NEW-POP
           END-IF.
