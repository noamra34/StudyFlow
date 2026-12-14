const REPO_ID = "CS26/Computer-Science";
const BRANCH = "main";
const BASE_API = `https://huggingface.co{REPO_ID}/tree/${BRANCH}`;
const BASE_RESOLVE = `https://huggingface.co{REPO_ID}/resolve/${BRANCH}`;

interface HFNode {
  type: "file" | "directory";
  path: string;
  size?: number;
}

interface CourseDoc {
  fileName: string;
  path: string;
  subCategory: string;
  sizeMB: string;
  openUrl: string;
  downloadUrl: string;
}

type CourseIndex = Record<string, CourseDoc[]>;

/**
 * 1. Fetch all files recursively from Hugging Face Hub (handles pagination)
 */
async function fetchAllFiles(): Promise<HFNode[]> {
  let allNodes: HFNode[] = [];
  let nextUrl: string | null = `${BASE_API}?recursive=true`;

  while (nextUrl) {
    const response = await fetch(nextUrl);
    if (!response.ok) {
      throw new Error(`HF API Error: ${response.status} ${response.statusText}`);
    }

    const data: HFNode[] = await response.json();
    allNodes = allNodes.concat(data);

    // Check Link header for pagination
    const linkHeader = response.headers.get("link");
    const nextMatch = linkHeader?.match(/<([^>]+)>;\s*rel="next"/);
    nextUrl = nextMatch ? nextMatch[1] : null;
  }

  return allNodes.filter((node) => node.type === "file");
}

/**
 * 2. Build URLs to open (view) or download a file
 */
function buildFileUrls(filePath: string) {
  const encodedPath = filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return {
    openUrl: `${BASE_RESOLVE}/${encodedPath}`,
    downloadUrl: `${BASE_RESOLVE}/${encodedPath}?download=true`,
  };
}

/**
 * 3. Map and index all documents grouped by course name
 */
function buildCourseIndex(files: HFNode[]): CourseIndex {
  const index: CourseIndex = {};

  for (const file of files) {
    // Ignore hidden/metadata files like .gitattributes or README.md at root
    const parts = file.path.split("/");
    if (parts.length < 2) continue;

    // Assumes structure like "CourseName/Category/file.pdf" or "Semester/CourseName/file.pdf"
    // Adjust index [0] or [1] depending on the exact root folder depth of CS26
    const courseName = parts[0]; 
    const fileName = parts[parts.length - 1];
    const subCategory = parts.length > 2 ? parts.slice(1, -1).join(" / ") : "General";

    const { openUrl, downloadUrl } = buildFileUrls(file.path);

    if (!index[courseName]) {
      index[courseName] = [];
    }

    index[courseName].push({
      fileName,
      path: file.path,
      subCategory,
      sizeMB: file.size ? (file.size / (1024 * 1024)).toFixed(2) + " MB" : "Unknown",
      openUrl,
      downloadUrl,
    });
  }

  return index;
}

/**
 * 4. Presentation Demo: List courses and open docs for a specific course
 */
async function runPresentation() {
  console.log("Fetching dataset structure from Hugging Face...");
  const files = await fetchAllFiles();
  const courseIndex = buildCourseIndex(files);

  const courses = Object.keys(courseIndex);
  console.log(`\nFound ${courses.length} top-level directories/courses:`);
  courses.forEach((c, i) => console.log(`  ${i + 1}. ${c} (${courseIndex[c].length} files)`));

  // Pick the first course as an example presentation
  const targetCourse = courses[0];
  if (targetCourse) {
    console.log(`\n--- Documents for Course: "${targetCourse}" ---`);
    const docs = courseIndex[targetCourse].slice(0, 5); // Show first 5 docs

    docs.forEach((doc) => {
      console.log(`\nFile: ${doc.fileName} [${doc.subCategory}] (${doc.sizeMB})`);
      console.log(`  Open in Browser : ${doc.openUrl}`);
      console.log(`  Direct Download : ${doc.downloadUrl}`);
    });
  }
}

runPresentation().catch(console.error);
