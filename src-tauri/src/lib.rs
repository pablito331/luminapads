use midir::{Ignore, MidiInput, MidiInputConnection};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[derive(Default)]
struct MidiState(Mutex<Option<MidiInputConnection<()>>>);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct MidiNoteEvent {
  note: u8,
  velocity: u8,
  channel: u8,
}

#[tauri::command]
fn midi_list_inputs() -> Result<Vec<String>, String> {
  let input = MidiInput::new("Lumina Pads").map_err(|error| error.to_string())?;
  input
    .ports()
    .iter()
    .map(|port| input.port_name(port).map_err(|error| error.to_string()))
    .collect()
}

#[tauri::command]
fn midi_start_input(
  app: AppHandle,
  state: State<'_, MidiState>,
  port_name: String,
) -> Result<(), String> {
  let mut input = MidiInput::new("Lumina Pads").map_err(|error| error.to_string())?;
  input.ignore(Ignore::None);

  let mut selected_port = None;
  for port in input.ports() {
    let name = input.port_name(&port).map_err(|error| error.to_string())?;
    if name == port_name {
      selected_port = Some(port);
      break;
    }
  }
  let port = selected_port.ok_or_else(|| format!("Controlador MIDI não encontrado: {port_name}"))?;

  let app_handle = app.clone();
  let connection = input
    .connect(
      &port,
      "Lumina Pads MIDI input",
      move |_timestamp, message, _| {
        if message.len() < 3 {
          return;
        }

        let status = message[0] & 0xF0;
        let velocity = message[2];
        if status != 0x90 || velocity == 0 {
          return;
        }

        let event = MidiNoteEvent {
          note: message[1],
          velocity,
          channel: message[0] & 0x0F,
        };
        if let Err(error) = app_handle.emit("midi-note", event) {
          eprintln!("Failed to emit MIDI note: {error}");
        }
      },
      (),
    )
    .map_err(|error| error.to_string())?;

  let mut current = state.0.lock().map_err(|error| error.to_string())?;
  *current = Some(connection);
  Ok(())
}

#[tauri::command]
fn midi_stop_input(state: State<'_, MidiState>) -> Result<(), String> {
  let connection = state
    .0
    .lock()
    .map_err(|error| error.to_string())?
    .take();
  drop(connection);
  Ok(())
}

pub fn run() {
  tauri::Builder::default()
    .manage(MidiState::default())
    .invoke_handler(tauri::generate_handler![
      midi_list_inputs,
      midi_start_input,
      midi_stop_input
    ])
    .run(tauri::generate_context!())
    .expect("failed to run Lumina Pads desktop app");
}
