## 1. Hugging Face Hub API Endpoints

Since the dataset is public, you do **not** need an API token for basic read access.

* **List all files & directories recursively:** Use the Hub Tree API with `recursive=true` to fetch the complete file tree in a single request:
  ```http
  GET https://huggingface.co/api/datasets/CS26/Computer-Science/tree/main?recursive=true
  ```
  > **Note:** If the repository has thousands of files, Hugging Face paginates this response using the `Link` HTTP header.

* **Open or download a specific file:** Once you have a file's path (e.g., `Semester_1/Calculus/lecture1.pdf`), construct its direct URL:
  * **View / Stream in browser (inline):**
    ```text
    https://huggingface.co/datasets/CS26/Computer-Science/resolve/main/<URL_ENCODED_FILE_PATH>
    ```
  * **Force Download:**
    ```text
    https://huggingface.co/datasets/CS26/Computer-Science/resolve/main/<URL_ENCODED_FILE_PATH>?download=true
    ```

---

## 2. Course Mapping & Indexing Strategy

To organize the files by course for your app, process the JSON array returned by the `/tree/main` endpoint:

1. **Filter by type:** Keep items where `type === "file"` (ignore `type === "directory"` entries since file paths already contain the folder hierarchy).
2. **Parse the path:** Split `item.path` by `/` (e.g., `Year_1/Data_Structures/Exams/2025.pdf`).
3. **Group by Course:** Map each file to its parent course folder, extract metadata (file extension, size, category like Exams, Lectures, Assignments), and save this lightweight JSON index in your app or database so you don't hit the Hugging Face API on every user click.

---

## 3. Instructions to Run the POC

1. **Initialize a project folder:**
   ```bash
   mkdir cs26-poc
   cd cs26-poc
   npm init -y
   ```

2. **Install TypeScript & `tsx`** (to run TypeScript directly without manual compiling):
   ```bash
   npm install -D typescript tsx @types/node
   ```

3. **Save the code above** into a file named `poc.ts`.

4. **Execute the script:**
   ```bash
   npx tsx poc.ts
   ```

---

## 4. Recommended App Architecture Notes

* **Cache the Index:** Do not call `fetchAllFiles()` every time a student loads your app. Run an indexing script once a day (or via a webhook/cron job) to generate a static `index.json` file that your frontend loads instantly.
* **Encoding Hebrew Characters:** Because the dataset contains Hebrew materials, folder and file names will likely include Hebrew characters. Always use `encodeURIComponent()` per path segment (as shown in `buildFileUrls`) so spaces and Hebrew characters resolve cleanly in browser `<iframe>` viewers or `<a href>` tags.
* **License Compliance:** Per the repository's terms of use, keep your student app strictly non-commercial and include attribution to the original content owners.
