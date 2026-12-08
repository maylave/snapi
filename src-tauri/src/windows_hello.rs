use windows::{
    Security::Credentials::UI::{
        UserConsentVerificationResult, UserConsentVerifier, UserConsentVerifierAvailability,
    },
    Win32::System::WinRT::IUserConsentVerifierInterop,
    core::{HSTRING, factory},
};
use windows_future::IAsyncOperation;

#[tauri::command]
pub async fn windows_hello_available(window: tauri::WebviewWindow) -> Result<bool, String> {
    if window.label() != "main" {
        return Ok(false);
    }
    let status = UserConsentVerifier::CheckAvailabilityAsync()
        .map_err(|error| error.to_string())?
        .await
        .map_err(|error| error.to_string())?;
    Ok(status == UserConsentVerifierAvailability::Available)
}

fn start_verification(
    window: &tauri::WebviewWindow,
) -> Result<IAsyncOperation<UserConsentVerificationResult>, String> {
    let owner = window.hwnd().map_err(|error| error.to_string())?;
    let verifier = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()
        .map_err(|error| error.to_string())?;
    // The operating system owns the prompt and ties it to the caller's window.
    unsafe {
        verifier.RequestVerificationForWindowAsync(owner, &HSTRING::from("Разблокировка Snapi"))
    }
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn verify_windows_hello(window: tauri::WebviewWindow) -> Result<bool, String> {
    if window.label() != "main" {
        return Ok(false);
    }
    let result = start_verification(&window)?
        .await
        .map_err(|error| error.to_string())?;
    Ok(result == UserConsentVerificationResult::Verified)
}
