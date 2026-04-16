function parseRetainedImagesField(rawValue) {
  if (rawValue === undefined) {
    return { provided: false, values: [] };
  }

  if (Array.isArray(rawValue)) {
    return {
      provided: true,
      values: rawValue
        .map((value) => (typeof value === "string" ? value.trim() : ""))
        .filter(Boolean),
    };
  }

  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    if (!trimmed) return { provided: true, values: [] };

    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return {
            provided: true,
            values: parsed
              .map((value) => (typeof value === "string" ? value.trim() : ""))
              .filter(Boolean),
          };
        }
      } catch (error) {
        return { provided: true, values: null };
      }
      return { provided: true, values: null };
    }

    return { provided: true, values: [trimmed] };
  }

  return { provided: true, values: null };
}

function resolveLegacyGalleryUpdate({
  currentImages,
  retainedImagesRaw,
  uploadedFiles,
  minImages = 1,
}) {
  const safeCurrentImages = Array.isArray(currentImages) ? currentImages : [];
  const { provided, values } = parseRetainedImagesField(retainedImagesRaw);
  if (values === null) {
    return { error: "existingImages must be a valid string array." };
  }

  const uploaded = Array.isArray(uploadedFiles)
    ? uploadedFiles.map((file) => `/uploads/images/${file.filename}`)
    : [];

  if (!provided && uploaded.length === 0) {
    return { shouldUpdate: false };
  }

  if (provided) {
    const currentSet = new Set(safeCurrentImages);
    const hasForeignImage = values.some((image) => !currentSet.has(image));
    if (hasForeignImage) {
      return { error: "One or more existingImages values are invalid." };
    }
  }

  // Backward compatibility:
  // - If existingImages is provided, merge retained + uploaded.
  // - If existingImages is omitted but new uploads exist, keep old full-replace behavior.
  const nextImages = provided ? [...values, ...uploaded] : [...uploaded];

  if (nextImages.length < minImages) {
    return { error: `At least ${minImages} gallery image is required.` };
  }

  const nextSet = new Set(nextImages);
  const removedImages = safeCurrentImages.filter((image) => !nextSet.has(image));

  return {
    shouldUpdate: true,
    nextImages,
    removedImages,
  };
}

module.exports = {
  resolveLegacyGalleryUpdate,
};
