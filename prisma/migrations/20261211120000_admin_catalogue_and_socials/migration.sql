-- Admin catalogue editing and more social profiles.
--
-- Additive only: two new columns with defaults and a new table, so it applies
-- to a live database without touching existing rows. Photos shipped in
-- /public have no ImageUpload row.

-- AlterTable
ALTER TABLE "SiteSettings" ADD COLUMN     "tiktokHandle" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "youtubeHandle" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "ImageUpload" (
    "id" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "productImageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImageUpload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ImageUpload_productImageId_key" ON "ImageUpload"("productImageId");

-- AddForeignKey
ALTER TABLE "ImageUpload" ADD CONSTRAINT "ImageUpload_productImageId_fkey" FOREIGN KEY ("productImageId") REFERENCES "ProductImage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
