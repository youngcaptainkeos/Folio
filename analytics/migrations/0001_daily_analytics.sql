CREATE TABLE daily_analytics (
  day TEXT PRIMARY KEY,
  visits INTEGER NOT NULL CHECK (visits >= 0),
  page_views INTEGER NOT NULL CHECK (page_views >= 0)
);

CREATE VIEW lifetime_analytics AS
SELECT SUM(visits) AS visits, SUM(page_views) AS page_views,
       MIN(day) AS first_day, MAX(day) AS through_day,
       CAST(julianday(MAX(day)) - julianday(MIN(day)) + 1 AS INTEGER) - COUNT(*) AS missing_days
FROM daily_analytics;
