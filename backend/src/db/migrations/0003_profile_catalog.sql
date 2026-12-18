CREATE TYPE "public"."energy" AS ENUM('outgoing', 'in_between', 'warm_up');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('woman', 'man', 'nonbinary');--> statement-breakpoint
CREATE TABLE "interest_categories" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "interest_categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" varchar(40) NOT NULL,
	"name" varchar(40) NOT NULL,
	"emoji" varchar(8) NOT NULL,
	"sort_order" smallint NOT NULL,
	CONSTRAINT "interest_categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "interest_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "interests" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "interests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" varchar(40) NOT NULL,
	"name" varchar(40) NOT NULL,
	"category_id" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" smallint NOT NULL,
	CONSTRAINT "interests_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "interests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "traits" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "traits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" varchar(40) NOT NULL,
	"name" varchar(40) NOT NULL,
	"sort_order" smallint NOT NULL,
	CONSTRAINT "traits_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "traits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user_interests" (
	"user_id" uuid NOT NULL,
	"interest_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_interests_user_id_interest_id_pk" PRIMARY KEY("user_id","interest_id")
);
--> statement-breakpoint
ALTER TABLE "user_interests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user_traits" (
	"user_id" uuid NOT NULL,
	"trait_id" integer NOT NULL,
	CONSTRAINT "user_traits_user_id_trait_id_pk" PRIMARY KEY("user_id","trait_id")
);
--> statement-breakpoint
ALTER TABLE "user_traits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "birthdate" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "gender" "gender";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "gender_self_described" varchar(40);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "open_to_genders" "gender"[] DEFAULT '{woman,man,nonbinary}'::gender[] NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "energy" "energy";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "neighborhood" varchar(40);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "waitlist_city" varchar(60);--> statement-breakpoint
ALTER TABLE "interests" ADD CONSTRAINT "interests_category_id_interest_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."interest_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_interests" ADD CONSTRAINT "user_interests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_interests" ADD CONSTRAINT "user_interests_interest_id_interests_id_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."interests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_traits" ADD CONSTRAINT "user_traits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_traits" ADD CONSTRAINT "user_traits_trait_id_traits_id_fk" FOREIGN KEY ("trait_id") REFERENCES "public"."traits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_interests_interest_id_idx" ON "user_interests" USING btree ("interest_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_open_to_own_gender" CHECK ("users"."gender" is null or "users"."gender" = any("users"."open_to_genders"));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_neighborhood_or_waitlist" CHECK ("users"."neighborhood" is null or "users"."waitlist_city" is null);--> statement-breakpoint
CREATE POLICY "signed-in users can read" ON "interest_categories" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "signed-in users can read" ON "interests" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "signed-in users can read" ON "traits" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "users can read their own interests" ON "user_interests" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("user_interests"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "users can read their own traits" ON "user_traits" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("user_traits"."user_id" = (select auth.uid()));--> statement-breakpoint

-- Supabase exposes new tables to its API roles; all writes go through the backend instead.
REVOKE ALL ON public.interest_categories, public.interests, public.traits, public.user_interests, public.user_traits FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.interest_categories, public.interests, public.traits, public.user_interests, public.user_traits TO authenticated;
--> statement-breakpoint

-- Seed data from src/db/seed/catalog.ts.
INSERT INTO public.interest_categories (slug, name, emoji, sort_order) VALUES
  ('outdoors', 'Outdoors', '🌲', 1),
  ('active-sports', 'Active & Sports', '🏃', 2),
  ('sports-fans', 'Sports Fans', '🏟️', 3),
  ('food-drink', 'Food & Drink', '☕', 4),
  ('tech-building', 'Tech & Building', '💻', 5),
  ('games', 'Games', '🎲', 6),
  ('music', 'Music', '🎵', 7),
  ('arts-making', 'Arts & Making', '🎨', 8),
  ('books-film-tv', 'Books, Film & TV', '📚', 9),
  ('going-out', 'Going Out', '🎉', 10),
  ('pets-animals', 'Pets & Animals', '🐾', 11),
  ('travel-lifestyle', 'Travel & Lifestyle', '🌍', 12),
  ('learning-growth', 'Learning & Growth', '🧠', 13);
--> statement-breakpoint
INSERT INTO public.interests (slug, name, category_id, sort_order)
SELECT v.slug, v.name, c.id, v.sort_order
FROM (VALUES
  ('hiking', 'Hiking', 'outdoors', 1),
  ('backpacking', 'Backpacking', 'outdoors', 2),
  ('camping', 'Camping', 'outdoors', 3),
  ('rock-climbing', 'Rock climbing', 'outdoors', 4),
  ('bouldering', 'Bouldering', 'outdoors', 5),
  ('skiing', 'Skiing', 'outdoors', 6),
  ('snowboarding', 'Snowboarding', 'outdoors', 7),
  ('kayaking', 'Kayaking', 'outdoors', 8),
  ('paddleboarding', 'Paddleboarding', 'outdoors', 9),
  ('mountain-biking', 'Mountain biking', 'outdoors', 10),
  ('trail-running', 'Trail running', 'outdoors', 11),
  ('fishing', 'Fishing', 'outdoors', 12),
  ('birdwatching', 'Birdwatching', 'outdoors', 13),
  ('gardening', 'Gardening', 'outdoors', 14),
  ('foraging', 'Foraging', 'outdoors', 15),
  ('running', 'Running', 'active-sports', 1),
  ('run-clubs', 'Run clubs', 'active-sports', 2),
  ('cycling', 'Cycling', 'active-sports', 3),
  ('weightlifting', 'Weightlifting', 'active-sports', 4),
  ('yoga', 'Yoga', 'active-sports', 5),
  ('pilates', 'Pilates', 'active-sports', 6),
  ('pickleball', 'Pickleball', 'active-sports', 7),
  ('tennis', 'Tennis', 'active-sports', 8),
  ('basketball', 'Basketball', 'active-sports', 9),
  ('soccer', 'Soccer', 'active-sports', 10),
  ('volleyball', 'Volleyball', 'active-sports', 11),
  ('ultimate-frisbee', 'Ultimate frisbee', 'active-sports', 12),
  ('swimming', 'Swimming', 'active-sports', 13),
  ('martial-arts', 'Martial arts', 'active-sports', 14),
  ('golf', 'Golf', 'active-sports', 15),
  ('dance', 'Dance', 'active-sports', 16),
  ('football', 'Football', 'sports-fans', 1),
  ('soccer-fan', 'Soccer (watching)', 'sports-fans', 2),
  ('baseball', 'Baseball', 'sports-fans', 3),
  ('basketball-fan', 'Basketball (watching)', 'sports-fans', 4),
  ('hockey', 'Hockey', 'sports-fans', 5),
  ('wnba', 'WNBA', 'sports-fans', 6),
  ('college-sports', 'College sports', 'sports-fans', 7),
  ('f1', 'F1', 'sports-fans', 8),
  ('mma-ufc', 'MMA / UFC', 'sports-fans', 9),
  ('fantasy-sports', 'Fantasy sports', 'sports-fans', 10),
  ('coffee', 'Coffee', 'food-drink', 1),
  ('brunch', 'Brunch', 'food-drink', 2),
  ('cooking', 'Cooking', 'food-drink', 3),
  ('baking', 'Baking', 'food-drink', 4),
  ('trying-new-restaurants', 'Trying new restaurants', 'food-drink', 5),
  ('food-trucks', 'Food trucks', 'food-drink', 6),
  ('farmers-markets', 'Farmers markets', 'food-drink', 7),
  ('craft-beer', 'Craft beer', 'food-drink', 8),
  ('wine', 'Wine', 'food-drink', 9),
  ('cocktails', 'Cocktails', 'food-drink', 10),
  ('tea', 'Tea', 'food-drink', 11),
  ('plant-based-cooking', 'Plant-based cooking', 'food-drink', 12),
  ('soul-food', 'Soul food', 'food-drink', 13),
  ('cookouts', 'Cookouts', 'food-drink', 14),
  ('software-engineering', 'Software engineering', 'tech-building', 1),
  ('startups', 'Startups', 'tech-building', 2),
  ('ai', 'AI', 'tech-building', 3),
  ('product-design', 'Product design', 'tech-building', 4),
  ('data-science', 'Data science', 'tech-building', 5),
  ('side-projects', 'Side projects', 'tech-building', 6),
  ('hackathons', 'Hackathons', 'tech-building', 7),
  ('open-source', 'Open source', 'tech-building', 8),
  ('gadgets', 'Gadgets', 'tech-building', 9),
  ('mechanical-keyboards', 'Mechanical keyboards', 'tech-building', 10),
  ('3d-printing', '3D printing', 'tech-building', 11),
  ('board-games', 'Board games', 'games', 1),
  ('tabletop-rpgs', 'D&D / tabletop RPGs', 'games', 2),
  ('video-games', 'Video games', 'games', 3),
  ('pc-gaming', 'PC gaming', 'games', 4),
  ('nintendo', 'Nintendo', 'games', 5),
  ('esports', 'Esports', 'games', 6),
  ('chess', 'Chess', 'games', 7),
  ('card-games', 'Card games (MTG, Pokémon)', 'games', 8),
  ('spades', 'Spades', 'games', 9),
  ('dominoes', 'Dominoes', 'games', 10),
  ('puzzles', 'Puzzles', 'games', 11),
  ('escape-rooms', 'Escape rooms', 'games', 12),
  ('live-concerts', 'Live concerts', 'music', 1),
  ('music-festivals', 'Music festivals', 'music', 2),
  ('indie-alternative', 'Indie / alternative', 'music', 3),
  ('hip-hop', 'Hip-hop', 'music', 4),
  ('rnb-soul', 'R&B / soul', 'music', 5),
  ('afrobeats', 'Afrobeats', 'music', 6),
  ('edm-raves', 'EDM / raves', 'music', 7),
  ('jazz', 'Jazz', 'music', 8),
  ('country', 'Country', 'music', 9),
  ('k-pop', 'K-pop', 'music', 10),
  ('playing-an-instrument', 'Playing an instrument', 'music', 11),
  ('djing', 'DJing', 'music', 12),
  ('vinyl-collecting', 'Vinyl collecting', 'music', 13),
  ('photography', 'Photography', 'arts-making', 1),
  ('film-photography', 'Film photography', 'arts-making', 2),
  ('drawing-painting', 'Drawing & painting', 'arts-making', 3),
  ('pottery', 'Pottery', 'arts-making', 4),
  ('knitting-crochet', 'Knitting & crochet', 'arts-making', 5),
  ('woodworking', 'Woodworking', 'arts-making', 6),
  ('writing', 'Writing', 'arts-making', 7),
  ('graphic-design', 'Graphic design', 'arts-making', 8),
  ('diy-crafts', 'DIY & crafts', 'arts-making', 9),
  ('sewing', 'Sewing', 'arts-making', 10),
  ('book-clubs', 'Book clubs', 'books-film-tv', 1),
  ('fiction', 'Fiction', 'books-film-tv', 2),
  ('nonfiction', 'Nonfiction', 'books-film-tv', 3),
  ('sci-fi-fantasy', 'Sci-fi & fantasy', 'books-film-tv', 4),
  ('comics-manga', 'Comics & manga', 'books-film-tv', 5),
  ('anime', 'Anime', 'books-film-tv', 6),
  ('movies', 'Movies', 'books-film-tv', 7),
  ('horror', 'Horror', 'books-film-tv', 8),
  ('reality-tv', 'Reality TV', 'books-film-tv', 9),
  ('documentaries', 'Documentaries', 'books-film-tv', 10),
  ('podcasts', 'Podcasts', 'books-film-tv', 11),
  ('trivia-nights', 'Trivia nights', 'going-out', 1),
  ('comedy-shows', 'Comedy shows', 'going-out', 2),
  ('karaoke', 'Karaoke', 'going-out', 3),
  ('nightlife', 'Nightlife', 'going-out', 4),
  ('breweries-bars', 'Breweries & bars', 'going-out', 5),
  ('theater', 'Theater', 'going-out', 6),
  ('museums', 'Museums', 'going-out', 7),
  ('art-walks', 'Art walks', 'going-out', 8),
  ('volunteering', 'Volunteering', 'going-out', 9),
  ('language-exchange', 'Language exchange', 'going-out', 10),
  ('supporting-black-owned-businesses', 'Supporting Black-owned businesses', 'going-out', 11),
  ('dogs', 'Dogs', 'pets-animals', 1),
  ('cats', 'Cats', 'pets-animals', 2),
  ('dog-parks', 'Dog parks', 'pets-animals', 3),
  ('reptiles', 'Reptiles', 'pets-animals', 4),
  ('fostering-animals', 'Fostering animals', 'pets-animals', 5),
  ('travel', 'Travel', 'travel-lifestyle', 1),
  ('road-trips', 'Road trips', 'travel-lifestyle', 2),
  ('van-life', 'Van life', 'travel-lifestyle', 3),
  ('thrifting', 'Thrifting', 'travel-lifestyle', 4),
  ('fashion', 'Fashion', 'travel-lifestyle', 5),
  ('streetwear', 'Streetwear', 'travel-lifestyle', 6),
  ('sneakers', 'Sneakers', 'travel-lifestyle', 7),
  ('houseplants', 'Houseplants', 'travel-lifestyle', 8),
  ('interior-design', 'Interior design', 'travel-lifestyle', 9),
  ('cars', 'Cars', 'travel-lifestyle', 10),
  ('motorcycles', 'Motorcycles', 'travel-lifestyle', 11),
  ('learning-languages', 'Learning languages', 'learning-growth', 1),
  ('investing-personal-finance', 'Investing & personal finance', 'learning-growth', 2),
  ('entrepreneurship', 'Entrepreneurship', 'learning-growth', 3),
  ('history', 'History', 'learning-growth', 4),
  ('science', 'Science', 'learning-growth', 5),
  ('philosophy', 'Philosophy', 'learning-growth', 6),
  ('public-speaking', 'Public speaking', 'learning-growth', 7),
  ('career-growth', 'Career growth', 'learning-growth', 8)
) AS v (slug, name, category_slug, sort_order)
JOIN public.interest_categories c ON c.slug = v.category_slug;
--> statement-breakpoint
INSERT INTO public.traits (slug, name, sort_order) VALUES
  ('planner', 'Planner', 1),
  ('spontaneous', 'Spontaneous', 2),
  ('night-owl', 'Night owl', 3),
  ('early-bird', 'Early bird', 4),
  ('homebody', 'Homebody', 5),
  ('always-out', 'Always out', 6),
  ('funny', 'Funny', 7),
  ('good-listener', 'Good listener', 8),
  ('competitive', 'Competitive', 9),
  ('creative', 'Creative', 10),
  ('chill', 'Chill', 11);
