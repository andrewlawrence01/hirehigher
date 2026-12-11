// ============================================
// HIRE HIGHER PROFILE AND PHOTO MANAGEMENT
// Firebase Authentication + Supabase Storage
// ============================================

// Load the existing Firebase setup.
// This preserves Molli's existing Firebase functionality.
import "./firebase.js";

import {
    getAuth,
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

import { createClient } from
    "https://esm.sh/@supabase/supabase-js@2";

// ============================================
// SUPABASE CONFIGURATION
// ============================================

const SUPABASE_URL =
    "https://oxxewesgoanhramereqef.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable__uQDiyha0ZqotP70FSQp-Q_bKLHOoyq";

const BUCKET_NAME = "profile-photos";

const BASE_URL =
    "https://andrewlawrence01.github.io/hirehigher/";

// ============================================
// INITIALIZE FIREBASE AND SUPABASE
// ============================================

const auth = getAuth();

const supabaseClient = createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
        accessToken: async () => {
            const user = auth.currentUser;

            return user
                ? await user.getIdToken()
                : null;
        }
    }
);

// ============================================
// PROFILE ELEMENTS
// ============================================

const profileForm = document.getElementById("profile-form");

if (profileForm) {
    const photoInput = document.getElementById("profile-photo");
    const photoPreview = document.getElementById("profile-photo-preview");
    const photoPlaceholder = document.getElementById("profile-photo-placeholder");
    const removePhotoButton = document.getElementById("remove-profile-photo");

    const nameInput = document.getElementById("profile-name");
    const emailInput = document.getElementById("profile-email");

    let currentUser = null;
    let selectedPhoto = null;

    const PHOTO_PATH = (uid) => `${uid}/avatar`;

    // ========================================
    // MESSAGE DISPLAY
    // ========================================

    function showMessage(message, type = "error") {
        let messageElement =
            profileForm.querySelector(".auth-message");

        if (!messageElement) {
            messageElement = document.createElement("p");
            messageElement.className = "auth-message";
            messageElement.setAttribute("role", "status");

            profileForm.prepend(messageElement);
        }

        messageElement.textContent = message;
        messageElement.dataset.type = type;
    }

    // ========================================
    // LOADING STATE
    // ========================================

    function setLoading(button, loading, originalText) {
        if (!button) return;

        button.disabled = loading;
        button.textContent = loading
            ? "Please wait..."
            : originalText;
    }

    // ========================================
    // DISPLAY PROFILE PHOTO
    // ========================================

    function displayProfilePhoto(url) {
        if (!url) {
            photoPreview.hidden = true;
            photoPreview.removeAttribute("src");
            photoPlaceholder.hidden = false;
            return;
        }

        photoPreview.src = url;
        photoPreview.hidden = false;
        photoPlaceholder.hidden = true;
    }

    function isCustomPhoto(url) {
        return Boolean(
            url &&
            url.includes(
                "/storage/v1/object/public/profile-photos/"
            )
        );
    }

    // ========================================
    // LOAD PROFILE
    // ========================================

    function loadProfile(user) {
        currentUser = user;

        nameInput.value = user.displayName || "";
        emailInput.value = user.email || "";

        displayProfilePhoto(user.photoURL || null);

        removePhotoButton.hidden =
            !isCustomPhoto(user.photoURL);
    }

    // ========================================
    // PREVIEW SELECTED PHOTO
    // ========================================

    photoInput.addEventListener("change", () => {
        const file = photoInput.files[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            showMessage(
                "Please choose a JPG, PNG, or WebP image."
            );

            photoInput.value = "";
            selectedPhoto = null;
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showMessage(
                "Your profile photo must be smaller than 5 MB."
            );

            photoInput.value = "";
            selectedPhoto = null;
            return;
        }

        selectedPhoto = file;

        const previewURL = URL.createObjectURL(file);

        displayProfilePhoto(previewURL);
    });

    // ========================================
    // UPLOAD PROFILE PHOTO
    // ========================================

    async function uploadProfilePhoto(user) {
        if (!selectedPhoto) return user.photoURL || null;

        const filePath = PHOTO_PATH(user.uid);

        const { error } = await supabaseClient
            .storage
            .from(BUCKET_NAME)
            .upload(filePath, selectedPhoto, {
                upsert: true,
                contentType: selectedPhoto.type,
                cacheControl: "3600"
            });

        if (error) throw error;

        const { data } = supabaseClient
            .storage
            .from(BUCKET_NAME)
            .getPublicUrl(filePath);

        const photoURL = data.publicUrl;

        await updateProfile(user, {
            photoURL: photoURL
        });

        return photoURL;
    }

    // ========================================
    // SAVE PROFILE
    // ========================================

    profileForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!currentUser) {
            showMessage("Please sign in before saving your profile.");
            return;
        }

        const saveButton = profileForm.querySelector(
            'button[type="submit"]'
        );

        const originalText = saveButton.textContent;

        setLoading(saveButton, true, originalText);

        try {
            const fullName = nameInput.value.trim();

            let photoURL = currentUser.photoURL || null;

            if (selectedPhoto) {
                photoURL = await uploadProfilePhoto(currentUser);
            }

            if (fullName !== (currentUser.displayName || "")) {
                await updateProfile(currentUser, {
                    displayName: fullName
                });
            }

            selectedPhoto = null;
            photoInput.value = "";

            // Refresh the current Firebase user object.
            await currentUser.reload();

            currentUser = auth.currentUser;

            displayProfilePhoto(
                currentUser.photoURL || photoURL
            );

            removePhotoButton.hidden =
                !isCustomPhoto(currentUser.photoURL);

            showMessage(
                "Your profile photo and name have been saved!",
                "success"
            );

        } catch (error) {
            console.error("Profile save error:", error);

            showMessage(
                error.message || "Unable to save your profile."
            );

        } finally {
            setLoading(saveButton, false, originalText);
        }
    });

    // ========================================
    // DELETE PROFILE PHOTO
    // ========================================

    removePhotoButton.addEventListener("click", async () => {
        if (!currentUser || !isCustomPhoto(currentUser.photoURL)) {
            return;
        }

        const confirmed = window.confirm(
            "Are you sure you want to remove your uploaded profile photo?"
        );

        if (!confirmed) return;

        const originalText = removePhotoButton.textContent;

        setLoading(removePhotoButton, true, originalText);

        try {
            const filePath = PHOTO_PATH(currentUser.uid);

            const { error } = await supabaseClient
                .storage
                .from(BUCKET_NAME)
                .remove([filePath]);

            if (error) throw error;

            // Restore the original Google profile picture, if available.
            const googleProvider = currentUser.providerData.find(
                provider => provider.providerId === "google.com"
            );

            const googlePhotoURL =
                googleProvider?.photoURL || null;

            await updateProfile(currentUser, {
                photoURL: googlePhotoURL
            });

            await currentUser.reload();

            currentUser = auth.currentUser;

            displayProfilePhoto(currentUser.photoURL);

            removePhotoButton.hidden = true;

            showMessage(
                "Your uploaded profile photo has been removed.",
                "success"
            );

        } catch (error) {
            console.error("Photo removal error:", error);

            showMessage(
                error.message || "Unable to remove your profile photo."
            );

        } finally {
            setLoading(
                removePhotoButton,
                false,
                originalText
            );
        }
    });

    // ========================================
    // AUTHENTICATION STATE
    // ========================================

    onAuthStateChanged(auth, (user) => {
        if (!user) {
            window.location.replace(
                BASE_URL + "signin.html"
            );

            return;
        }

        loadProfile(user);
    });
}