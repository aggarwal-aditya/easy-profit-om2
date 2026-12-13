Easy Profit — Web version (revenue management pilot)
====================================================

HOW TO RUN
----------
Double-click:   EasyProfit.html
(It opens in your default browser. No internet, no Java, no install — the
whole app, including the original images, is inside that one file.)

If double-click opens the code instead of the page, right-click EasyProfit.html
-> Open With -> your browser (Chrome / Safari / Firefox).

WHAT IT IS
----------
A faithful web re-implementation of the original INSEAD "Easy Profit v1.1"
Java simulation. You are an airline revenue manager selling 100 seats over the
15 weeks before departure; you set a leisure "booking limit" (seats reserved
for late, higher-paying business travellers) to maximize revenue.

Three challenges (same as the original):
  1. Static Booking Limit        — one limit for the whole horizon
  2. Dynamic & Multiple Limits   — revise the limit week by week
  3. Sensitivity Analysis        — change demand/prices (Normal demand model)

Controls:
  One week      — advance the current flight by one week (watch the plane fill)
  One flight    — simulate a full 15-week flight at the current booking limit
  100x Flights  — sweep every booking limit (0..100), 100 flights each, and
                  plot the average-revenue curve (this builds the Revenue Report)
  Memory 1/2/3  — save / view revenue curves (pre-loaded with the original data)

ACCURACY
--------
The simulation engine (Mersenne-Twister RNG, Poisson & Gaussian demand, booking
logic, revenue/forgone-revenue maths) was ported 1:1 from the original program
and verified to produce byte-for-byte identical numbers to the original Java.

FILES
-----
  EasyProfit.html   <- open this
  source/           <- readable, un-bundled source (html + js) for reference
