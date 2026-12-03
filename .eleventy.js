module.exports = function(eleventyConfig) {

   // 1. Add this Cache Buster filter!
  eleventyConfig.addFilter("cacheBust", (url) => {
    return `${url}?v=${Date.now()}`;
  });
  
  // 1. Tell Eleventy to copy CSS files directly to the output folder
  eleventyConfig.addPassthroughCopy("src/styles.css");

  // 2. Tell Eleventy to copy your fonts/images folder to the output folder
  eleventyConfig.addPassthroughCopy("src/assets");

  eleventyConfig.addPassthroughCopy("src/posts/**/*.jpg");
  eleventyConfig.addPassthroughCopy("src/posts/**/*.png");
  eleventyConfig.addPassthroughCopy("src/posts/**/*.gif"); 
  eleventyConfig.addPassthroughCopy("src/posts/**/*.webp");
  eleventyConfig.addPassthroughCopy("src/*.js");
  // 3. Gather all unique categories for the category cloud
  eleventyConfig.addCollection("categoryList", function(collection) {
    let categorySet = new Set();
    collection.getAll().forEach(function(item) {
      if( "categories" in item.data ) {
        let cats = item.data.categories;
        if (typeof cats === "string") cats = [cats]; 
        for (const cat of cats) {
          categorySet.add(cat);
        }
      }
    });
    return [...categorySet].sort();
  });

  return {
    dir: {
      input: "src",
      includes: "_includes",
      output: "_site"
    },
    markdownTemplateEngine: "liquid", 
    htmlTemplateEngine: "liquid",
    pathPrefix: process.env.PATH_PREFIX || "/"
  };
};