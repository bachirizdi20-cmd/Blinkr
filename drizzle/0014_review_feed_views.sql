CREATE TABLE `review_feed_views` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `reviewId` int NOT NULL,
  `lastSeenCommentId` int NOT NULL DEFAULT 0,
  `lastSeenAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `review_feed_views_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `review_feed_views_user_review_idx` ON `review_feed_views` (`userId`,`reviewId`);
--> statement-breakpoint
CREATE INDEX `review_feed_views_user_seen_idx` ON `review_feed_views` (`userId`,`lastSeenAt`);
