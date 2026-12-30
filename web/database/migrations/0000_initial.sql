CREATE TYPE "public"."allergen" AS ENUM('milk', 'eggs', 'fish', 'shellfish', 'tree_nuts', 'peanuts', 'wheat', 'soy', 'sesame');--> statement-breakpoint
CREATE TYPE "public"."count_status" AS ENUM('open', 'closed', 'unlocked', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."cup_weight_unit" AS ENUM('oz', 'g');--> statement-breakpoint
CREATE TYPE "public"."each_size_format" AS ENUM('per_pound', 'per_case', 'oz', 'g', 'lb', 'floz', 'qt', 'gal', 'l');--> statement-breakpoint
CREATE TYPE "public"."label_review" AS ENUM('none', 'allergens', 'ingredients');--> statement-breakpoint
CREATE TYPE "public"."offer_approval" AS ENUM('default', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."recipe_history_reason" AS ENUM('changed', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."recipe_kind" AS ENUM('plate', 'sub');--> statement-breakpoint
CREATE TYPE "public"."restore_point_reason" AS ENUM('daily', 'manual', 'before_restore');--> statement-breakpoint
CREATE TYPE "public"."unit" AS ENUM('g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'floz', 'cup', 'pt', 'qt', 'gal', 'ea');--> statement-breakpoint
CREATE TYPE "public"."weight_source" AS ENUM('pack_size', 'supplier_chart', 'standard', 'estimate', 'manual');--> statement-breakpoint
CREATE TYPE "public"."yield_source" AS ENUM('usda_food_buying_guide', 'usda_food_database', 'alaska_sea_grant', 'cutting_example', 'fish_yield_chart');--> statement-breakpoint
CREATE TABLE "inventory_count_lines" (
	"count_id" text NOT NULL,
	"product_id" text NOT NULL,
	"product_name" text NOT NULL,
	"category" text NOT NULL,
	"unit" "unit" NOT NULL,
	"supplier_name" text NOT NULL,
	"quantity" double precision,
	"unit_price" numeric(14, 6),
	CONSTRAINT "inventory_count_lines_count_id_product_id_pk" PRIMARY KEY("count_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "inventory_counts" (
	"id" text PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"status" "count_status" NOT NULL,
	"note" text,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"canceled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "kitchen_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"target_food_cost_percent" double precision,
	"alert_change_percent" double precision DEFAULT 5 NOT NULL,
	"alert_expensive_change_percent" double precision DEFAULT 2 NOT NULL,
	"alert_expensive_pack_price" numeric(12, 4) DEFAULT 100 NOT NULL,
	"alert_expensive_price_per_pound" numeric(12, 4) DEFAULT 10 NOT NULL,
	CONSTRAINT "settings_has_one_row" CHECK ("kitchen_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "nutrition_facts" (
	"product_id" text PRIMARY KEY NOT NULL,
	"product_name" text NOT NULL,
	"contains" "allergen"[] NOT NULL,
	"check_label_for" "allergen"[] NOT NULL,
	"is_blend" boolean NOT NULL,
	"label_review" "label_review" NOT NULL,
	"source" text,
	"is_close_match" boolean NOT NULL,
	"per100_grams" jsonb
);
--> statement-breakpoint
CREATE TABLE "order_lines" (
	"product_id" text PRIMARY KEY NOT NULL,
	"packs" integer NOT NULL,
	CONSTRAINT "order_packs_is_positive" CHECK ("order_lines"."packs" > 0)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"stock_unit" "unit" NOT NULL,
	"search_aliases" text,
	"quantity_on_hand" double precision DEFAULT 0 NOT NULL,
	"is_made_in_house" boolean DEFAULT false NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"grams_per_each" double precision,
	"grams_per_ml" double precision,
	"each_weight_source" "weight_source",
	"cup_weight_source" "weight_source",
	"each_size_format" "each_size_format",
	"cup_weight_unit" "cup_weight_unit" DEFAULT 'oz' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_history" (
	"id" text PRIMARY KEY NOT NULL,
	"recipe_id" text NOT NULL,
	"reason" "recipe_history_reason" NOT NULL,
	"recipe" jsonb NOT NULL,
	"is_quick_edit" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"recipe_id" text NOT NULL,
	"position" integer NOT NULL,
	"product_id" text,
	"sub_recipe_id" text,
	"custom_name" text,
	"recipe_only_pricing" jsonb,
	"quantity" double precision NOT NULL,
	"unit" "unit" NOT NULL,
	"trim_yield_id" text,
	"custom_yield_percent" double precision,
	CONSTRAINT "recipe_ingredients_recipe_id_position_pk" PRIMARY KEY("recipe_id","position"),
	CONSTRAINT "ingredient_is_one_kind" CHECK (num_nonnulls("recipe_ingredients"."product_id", "recipe_ingredients"."sub_recipe_id", "recipe_ingredients"."custom_name") = 1),
	CONSTRAINT "ingredient_has_one_yield" CHECK (num_nonnulls("recipe_ingredients"."trim_yield_id", "recipe_ingredients"."custom_yield_percent") <= 1)
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" "recipe_kind" NOT NULL,
	"category" text NOT NULL,
	"batch_quantity" double precision NOT NULL,
	"batch_unit" "unit" NOT NULL,
	"portions" double precision DEFAULT 1 NOT NULL,
	"menu_price" numeric(12, 4),
	"target_food_cost_percent" double precision,
	"is_on_menu" boolean DEFAULT true NOT NULL,
	"steps" text[] NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	CONSTRAINT "recipe_batch_is_positive" CHECK ("recipes"."batch_quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "restore_points" (
	"id" text PRIMARY KEY NOT NULL,
	"reason" "restore_point_reason" NOT NULL,
	"kitchen_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recipe_count" integer NOT NULL,
	"product_count" integer NOT NULL,
	"snapshot" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier_offers" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"supplier_id" text,
	"sku" text,
	"pack_quantity" double precision NOT NULL,
	"pack_unit" "unit" NOT NULL,
	"price" numeric(12, 4) NOT NULL,
	"previous_price" numeric(12, 4),
	"acknowledged_price" numeric(12, 4),
	"approval" "offer_approval" DEFAULT 'default' NOT NULL,
	"price_updated_at" timestamp with time zone,
	CONSTRAINT "offer_pack_quantity_is_positive" CHECK ("supplier_offers"."pack_quantity" > 0),
	CONSTRAINT "offer_price_is_not_negative" CHECK ("supplier_offers"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"is_trusted" boolean DEFAULT false NOT NULL,
	CONSTRAINT "suppliers_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "trim_yields" (
	"id" text PRIMARY KEY NOT NULL,
	"food_name" text NOT NULL,
	"name" text NOT NULL,
	"percent" double precision NOT NULL,
	"source" "yield_source" NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "yield_foods" (
	"name" text PRIMARY KEY NOT NULL,
	"keywords" text[] NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_count_id_inventory_counts_id_fk" FOREIGN KEY ("count_id") REFERENCES "public"."inventory_counts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_sub_recipe_id_recipes_id_fk" FOREIGN KEY ("sub_recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_trim_yield_id_trim_yields_id_fk" FOREIGN KEY ("trim_yield_id") REFERENCES "public"."trim_yields"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_offers" ADD CONSTRAINT "supplier_offers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_offers" ADD CONSTRAINT "supplier_offers_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trim_yields" ADD CONSTRAINT "trim_yields_food_name_yield_foods_name_fk" FOREIGN KEY ("food_name") REFERENCES "public"."yield_foods"("name") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "only_one_open_count" ON "inventory_counts" USING btree ("status") WHERE "inventory_counts"."status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "one_count_per_date" ON "inventory_counts" USING btree ("date") WHERE "inventory_counts"."status" <> 'canceled';--> statement-breakpoint
CREATE INDEX "recipe_history_recipe_id_created_at_index" ON "recipe_history" USING btree ("recipe_id","created_at");--> statement-breakpoint
CREATE INDEX "recipe_ingredients_product_id_index" ON "recipe_ingredients" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "recipe_ingredients_sub_recipe_id_index" ON "recipe_ingredients" USING btree ("sub_recipe_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_daily_restore_point" ON "restore_points" USING btree ("kitchen_date") WHERE "restore_points"."reason" = 'daily';--> statement-breakpoint
CREATE INDEX "supplier_offers_product_id_index" ON "supplier_offers" USING btree ("product_id");