//! Secure API-key storage.
//!
//! Keys live in the OS credential store (Windows Credential Manager via the
//! `keyring` crate). They are never written to config files, never logged, and
//! never returned to the frontend.

use keyring::Entry;

use crate::ai::AiError;

const SERVICE: &str = "bob";
const MAX_KEY_LEN: usize = 4096;

fn entry(provider: &str) -> Result<Entry, AiError> {
    Entry::new(SERVICE, provider).map_err(|_| AiError::key_store_failure())
}

fn validate_key(key: &str) -> Result<&str, AiError> {
    let key = key.trim();
    if key.is_empty() {
        return Err(AiError::invalid_request("Enter your Gemini API key."));
    }
    if key.len() > MAX_KEY_LEN {
        return Err(AiError::invalid_request("That API key looks too long."));
    }
    if key.chars().any(char::is_whitespace) {
        return Err(AiError::invalid_request(
            "API keys don't contain spaces. Paste the key exactly as shown.",
        ));
    }
    Ok(key)
}

pub fn store_api_key(provider: &str, key: &str) -> Result<(), AiError> {
    let key = validate_key(key)?;
    entry(provider)?
        .set_password(key)
        .map_err(|_| AiError::key_store_failure())
}

pub fn load_api_key(provider: &str) -> Result<Option<String>, AiError> {
    let entry = entry(provider)?;
    match entry.get_password() {
        Ok(key) => {
            let key = key.trim();
            if key.is_empty() {
                Ok(None)
            } else {
                Ok(Some(key.to_string()))
            }
        }
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err(AiError::key_store_failure()),
    }
}

pub fn remove_api_key(provider: &str) -> Result<(), AiError> {
    match entry(provider)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(AiError::key_store_failure()),
    }
}

/// True when a key exists. Keyring failures are treated as "not configured"
/// so the app still starts and can surface the real error when saving.
pub fn is_configured(provider: &str) -> bool {
    matches!(load_api_key(provider), Ok(Some(_)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiErrorCode;

    #[test]
    fn rejects_blank_keys_without_touching_the_store() {
        let error = store_api_key("test-provider", "   ").unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidRequest);
    }

    #[test]
    fn rejects_keys_with_whitespace() {
        let error = store_api_key("test-provider", "abc def").unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidRequest);
    }
}
