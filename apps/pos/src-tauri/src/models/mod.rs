//! Shared data models for the POS backend.
//!
//! Each entity module contains both the API-facing structs and the equivalent
//! SQLite row structs used by the offline database, plus the conversions
//! between them. Keeping both shapes side by side makes schema mismatches
//! obvious and stops the online commands and offline queries from depending on
//! each other for their type definitions.

pub mod atributo;
pub mod audit_logs;
pub mod categoria;
pub mod estoque;
pub mod fabricante;
pub mod filters;
pub mod grupo;
pub mod loja;
pub mod mercadoria;
pub mod restore;
pub mod usuarios;
