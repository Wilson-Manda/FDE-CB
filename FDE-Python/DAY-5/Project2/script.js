// ---------------------------------------------
// CONFIGURATION
// ---------------------------------------------

const MAX_FILE_SIZE = 10 * 1024 * 1024;


// We will replace this later with the real
// Lambda Function URL.

const LAMBDA_FUNCTION_URL =
    "https://ndhrguyyw7fubhzd43howkmvbu0bakqs.lambda-url.ap-south-1.on.aws/";


// ---------------------------------------------
// DOM ELEMENTS
// ---------------------------------------------

const dropArea =
    document.getElementById("dropArea");

const fileInput =
    document.getElementById("fileInput");

const fileList =
    document.getElementById("fileList");

const uploadButton =
    document.getElementById("uploadButton");

const clearButton =
    document.getElementById("clearButton");

const overallStatus =
    document.getElementById("overallStatus");


let selectedFiles = [];


// ---------------------------------------------
// CLICK DROP AREA
// ---------------------------------------------

dropArea.addEventListener(
    "click",
    () => {

        fileInput.click();

    }
);


// ---------------------------------------------
// FILE BROWSER
// ---------------------------------------------

fileInput.addEventListener(
    "change",
    (event) => {

        addFiles(
            Array.from(event.target.files)
        );

        fileInput.value = "";

    }
);


// ---------------------------------------------
// DRAG AND DROP
// ---------------------------------------------

dropArea.addEventListener(
    "dragover",
    (event) => {

        event.preventDefault();

        dropArea.classList.add(
            "dragging"
        );

    }
);


dropArea.addEventListener(
    "dragleave",
    () => {

        dropArea.classList.remove(
            "dragging"
        );

    }
);


dropArea.addEventListener(
    "drop",
    (event) => {

        event.preventDefault();

        dropArea.classList.remove(
            "dragging"
        );

        addFiles(
            Array.from(
                event.dataTransfer.files
            )
        );

    }
);


// ---------------------------------------------
// ADD FILES
// ---------------------------------------------

function addFiles(files) {

    for (const file of files) {

        selectedFiles.push({

            id: crypto.randomUUID(),

            file: file,

            status: "Ready",

            progress: 0

        });

    }

    renderFiles();

}


// ---------------------------------------------
// REMOVE FILE
// ---------------------------------------------

function removeFile(id) {

    selectedFiles =
        selectedFiles.filter(
            item => item.id !== id
        );

    renderFiles();

}


// ---------------------------------------------
// FILE SIZE FORMAT
// ---------------------------------------------

function formatBytes(bytes) {

    if (bytes < 1024) {

        return `${bytes} B`;

    }

    if (bytes < 1024 * 1024) {

        return `${(
            bytes / 1024
        ).toFixed(1)} KB`;

    }

    return `${(
        bytes /
        (1024 * 1024)
    ).toFixed(1)} MB`;

}


// ---------------------------------------------
// RENDER FILE LIST
// ---------------------------------------------

function renderFiles() {

    fileList.innerHTML = "";


    if (selectedFiles.length === 0) {

        fileList.innerHTML = `
            <p class="empty-message">
                No files selected yet.
            </p>
        `;

        return;

    }


    for (const item of selectedFiles) {

        const card =
            document.createElement("div");

        card.className = "file-card";


        const extension =
            item.file.name
                .split(".")
                .pop()
                .toUpperCase()
                .slice(0, 4);


        card.innerHTML = `

            <div class="file-icon">
                ${extension}
            </div>

            <div class="file-info">

                <div class="file-name">
                    ${escapeHtml(item.file.name)}
                </div>

                <div class="file-size">
                    ${formatBytes(item.file.size)}
                </div>

                <div
                    class="file-status
                    ${
                        item.status === "Uploaded"
                            ? "success"
                            : item.status.startsWith("Error")
                            ? "error"
                            : ""
                    }"
                >
                    ${escapeHtml(item.status)}
                </div>

                <div class="progress-track">

                    <div
                        class="progress-bar"
                        style="width:
                        ${item.progress}%"
                    ></div>

                </div>

            </div>

            <button
                class="remove-button"
                data-id="${item.id}"
                type="button"
            >
                &times;
            </button>

        `;


        card
            .querySelector(
                ".remove-button"
            )
            .addEventListener(
                "click",
                () => removeFile(item.id)
            );


        fileList.appendChild(card);

    }

}


// ---------------------------------------------
// BASIC OUTPUT ESCAPING
// ---------------------------------------------

function escapeHtml(value) {

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}


// ---------------------------------------------
// GET PRESIGNED URL FROM LAMBDA
// ---------------------------------------------

async function getUploadUrl(file) {

    const response =
        await fetch(
            LAMBDA_FUNCTION_URL,
            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json"

                },

                body: JSON.stringify({

                    fileName: file.name,

                    contentType:
                        file.type ||
                        "application/octet-stream",

                    size: file.size

                })

            }
        );


    const data =
        await response.json();


    if (!response.ok) {

        throw new Error(
            data.error ||
            `Could not get upload URL (HTTP ${response.status})`
        );

    }


    return data;

}


// ---------------------------------------------
// UPLOAD FILE DIRECTLY TO S3
// ---------------------------------------------

async function uploadToS3(
    file,
    uploadUrl
) {

    const response =
        await fetch(
            uploadUrl,
            {

                method: "PUT",

                headers: {

                    "Content-Type":
                        file.type ||
                        "application/octet-stream"

                },

                body: file

            }
        );


    if (!response.ok) {

        throw new Error(
            `S3 upload failed (HTTP ${response.status})`
        );

    }

}


// ---------------------------------------------
// UPLOAD ONE FILE
// ---------------------------------------------

async function uploadFile(item) {

    if (
        item.file.size <= 0 ||
        item.file.size > MAX_FILE_SIZE
    ) {

        throw new Error(
            "File must be between 1 byte and 10 MB"
        );

    }


    item.status =
        "Getting secure upload URL...";

    item.progress = 20;

    renderFiles();


    const result =
        await getUploadUrl(
            item.file
        );


    item.status =
        "Uploading to S3...";

    item.progress = 60;

    renderFiles();


    await uploadToS3(
        item.file,
        result.uploadUrl
    );


    item.status = "Uploaded";

    item.progress = 100;

    item.key = result.key;

    renderFiles();

}


// ---------------------------------------------
// UPLOAD ALL FILES
// ---------------------------------------------

uploadButton.addEventListener(
    "click",
    async () => {

        if (selectedFiles.length === 0) {

            overallStatus.textContent =
                "Select at least one file.";

            return;

        }


        uploadButton.disabled = true;

        clearButton.disabled = true;

        overallStatus.textContent =
            "Uploading...";


        let uploaded = 0;

        let failed = 0;


        for (const item of selectedFiles) {

            try {

                await uploadFile(item);

                uploaded++;

            }

            catch (error) {

                console.error(error);

                item.status =
                    `Error: ${error.message}`;

                item.progress = 0;

                failed++;

                renderFiles();

            }

        }


        overallStatus.textContent =
            `${uploaded} uploaded, ${failed} failed.`;


        uploadButton.disabled = false;

        clearButton.disabled = false;

    }
);


// ---------------------------------------------
// CLEAR LIST
// ---------------------------------------------

clearButton.addEventListener(
    "click",
    () => {

        selectedFiles = [];

        overallStatus.textContent = "";

        renderFiles();

    }
);


// Initial render
renderFiles();