use std::time::Duration;

use crate::ApiResponse;
use crate::RustApiError;
use printers::common::base::job::PrinterJobOptions;
use printers::common::base::job::PrinterJobState;
use printers::get_printer_by_name;
use printers::{get_default_printer, get_printers};
use serde::Deserialize;
use serde::Serialize;
use tauri::AppHandle;
use tauri::Emitter;
use tokio::time::Instant;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintersList {
    pub available_printers: Vec<String>,
    pub default_printer: Option<String>,
}

#[derive(Serialize, Deserialize, PartialEq, Clone, Copy)]
pub enum PrinterJobStatus {
    Pending,
    Printing,
    Cancelled,
    Completed,
    Unknown,
}
fn map_state(printer_state: &PrinterJobState) -> PrinterJobStatus {
    match printer_state {
        PrinterJobState::PENDING => PrinterJobStatus::Pending,
        PrinterJobState::PROCESSING => PrinterJobStatus::Printing,
        PrinterJobState::CANCELLED => PrinterJobStatus::Cancelled,
        PrinterJobState::COMPLETED => PrinterJobStatus::Completed,
        PrinterJobState::PAUSED => PrinterJobStatus::Pending,
        PrinterJobState::UNKNOWN => PrinterJobStatus::Unknown,
    }
}

pub fn check_print_job_status(job_id: u64, printer: String) -> PrinterJobStatus {
    let printer = get_printer_by_name(&printer);

    if let Some(printer) = printer {
        match printer
            .get_active_jobs()
            .iter()
            .find(|job| job.id == job_id)
        {
            None => return PrinterJobStatus::Completed,
            Some(job) => return map_state(&job.state),
        }
    } else {
        return PrinterJobStatus::Unknown;
    }
}

pub fn watch_print_job(job_id: u64, printer: String, app: &AppHandle) -> Result<(), RustApiError> {
    let app = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let mut last: Option<PrinterJobStatus> = None;

        loop {
            let status = check_print_job_status(job_id, printer.clone());
            let timed_out = started.elapsed() > Duration::from_secs(300);
            let status = if timed_out {
                PrinterJobStatus::Unknown
            } else {
                status
            };

            if last != Some(status) {
                last = Some(status);
                let _ = app.emit("PRINT://status", status);
            }

            if matches!(
                status,
                PrinterJobStatus::Completed | PrinterJobStatus::Cancelled
            ) {
                break;
            }

            std::thread::sleep(Duration::from_millis(1000));
        }
    });
    Ok(())
}

#[tauri::command]
pub fn get_printers_command() -> Result<PrintersList, RustApiError> {
    let printers = get_printers()
        .iter()
        .map(|printer| printer.name.clone())
        .collect();
    let default_printer = get_default_printer().map(|printer| printer.name.clone());

    Ok(PrintersList {
        available_printers: printers,
        default_printer: default_printer,
    })
}

#[tauri::command]
pub async fn print_pdf(
    printer_name: String,
    pdf_bytes: Vec<u8>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let printer = printers::get_printer_by_name(&printer_name)
        .ok_or(RustApiError::from_str("Impressora inválida."))?;

    let job = printer
        .print(&pdf_bytes, PrinterJobOptions::none())
        .map_err(|err| {
            eprintln!("{:?}", err);
            RustApiError::from_str("Erro ao imprimir.")
        })?;
    watch_print_job(job, printer_name, &app)?;
    Ok("Enviado à empresora.".into())
}
