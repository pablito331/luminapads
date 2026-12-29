package com.pablito331.luminapads;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.facebook.react.modules.core.PermissionAwareActivity;
import com.facebook.react.modules.core.PermissionListener;

import java.io.Closeable;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

public class LuminaMidiModule extends ReactContextBaseJavaModule {
  private static final int BLUETOOTH_PERMISSION_REQUEST = 4831;
  private static final String BLUETOOTH_INPUT_PREFIX = "BLE-MIDI|";
  private static final ParcelUuid BLE_MIDI_SERVICE =
      new ParcelUuid(UUID.fromString("03B80E5A-EDE8-4B33-A751-6CE34EC4C700"));
  private final ReactApplicationContext context;
  private final MidiManager midiManager;
  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private final ConcurrentHashMap<String, BluetoothDevice> bluetoothMidiDevices = new ConcurrentHashMap<>();
  private MidiDevice currentDevice;
  private MidiOutputPort currentPort;

  LuminaMidiModule(ReactApplicationContext context) {
    super(context);
    this.context = context;
    this.midiManager = (MidiManager) context.getSystemService(Context.MIDI_SERVICE);
  }

  @NonNull
  @Override
  public String getName() {
    return "LuminaMidi";
  }

  @ReactMethod
  public void listInputs(Promise promise) {
    try {
      Set<String> names = new LinkedHashSet<>();
      for (MidiDeviceInfo info : availableDevices()) {
        String deviceName = info.getProperties().getString(MidiDeviceInfo.PROPERTY_NAME);
        if (deviceName == null || deviceName.trim().isEmpty()) {
          deviceName = "MIDI " + info.getId();
        }
        MidiDeviceInfo.PortInfo[] ports = info.getPorts();
        for (int portIndex = 0; portIndex < ports.length; portIndex++) {
          MidiDeviceInfo.PortInfo port = ports[portIndex];
          if (port.getType() == MidiDeviceInfo.PortInfo.TYPE_OUTPUT) {
            String portName = port.getName();
            names.add(inputKey(deviceName, portName, portIndex));
          }
        }
      }
      promise.resolve(Arguments.fromList(new ArrayList<>(names)));
    } catch (Exception error) {
      promise.reject("MIDI_LIST_FAILED", "Não foi possível listar entradas MIDI.", error);
    }
  }

  @ReactMethod
  public void scanBluetoothInputs(Promise promise) {
    withBluetoothPermission(
        promise,
        () -> scanBluetoothMidiInputs(new LinkedHashSet<>(), promise),
        requiredBluetoothPermissions()
    );
  }

  @ReactMethod
  public void startInput(String inputName, Promise promise) {
    if (inputName.startsWith(BLUETOOTH_INPUT_PREFIX)) {
      withBluetoothPermission(
          promise,
          () -> openInput(inputName, promise),
          bluetoothConnectPermissions()
      );
    } else {
      openInput(inputName, promise);
    }
  }

  @ReactMethod
  public void stopInput(Promise promise) {
    closeCurrentInput();
    promise.resolve(null);
  }

  @ReactMethod
  public void addListener(String eventName) {
    // Required by NativeEventEmitter.
  }

  @ReactMethod
  public void removeListeners(double count) {
    // Required by NativeEventEmitter.
  }

  private void withBluetoothPermission(Promise promise, Runnable action, String[] permissions) {
    boolean allGranted = true;
    for (String permission : permissions) {
      if (context.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
        allGranted = false;
        break;
      }
    }
    if (allGranted) {
      action.run();
      return;
    }

    Activity activity = getCurrentActivity();
    if (!(activity instanceof PermissionAwareActivity)) {
      promise.reject("MIDI_NO_ACTIVITY", "Abra o Lumina Pads para conceder acesso Bluetooth.");
      return;
    }

    ((PermissionAwareActivity) activity).requestPermissions(
        permissions,
        BLUETOOTH_PERMISSION_REQUEST,
        new PermissionListener() {
          @Override
          public boolean onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
            if (requestCode != BLUETOOTH_PERMISSION_REQUEST) return false;
            boolean granted = grantResults.length == permissions.length;
            for (int result : grantResults) {
              granted &= result == PackageManager.PERMISSION_GRANTED;
            }
            if (granted) {
              action.run();
            } else {
              promise.reject("MIDI_PERMISSION_DENIED", "Permita Bluetooth e localização para buscar MIDI Bluetooth.");
            }
            return true;
          }
        }
    );
  }

  private String[] requiredBluetoothPermissions() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      return new String[]{Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT};
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      return new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
    }
    return new String[0];
  }

  private String[] bluetoothConnectPermissions() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      return new String[]{Manifest.permission.BLUETOOTH_CONNECT};
    }
    return new String[0];
  }

  private void scanBluetoothMidiInputs(Set<String> names, Promise promise) {
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    BluetoothLeScanner scanner = adapter == null || !adapter.isEnabled() ? null : adapter.getBluetoothLeScanner();
    if (scanner == null) {
      promise.resolve(Arguments.fromList(new ArrayList<>(names)));
      return;
    }

    AtomicBoolean completed = new AtomicBoolean(false);
    ScanCallback callback = new ScanCallback() {
      @Override
      public void onScanResult(int callbackType, ScanResult result) {
        BluetoothDevice device = result.getDevice();
        String deviceName = device.getName();
        if (deviceName == null || deviceName.trim().isEmpty()) {
          deviceName = device.getAddress();
        }
        String inputName = BLUETOOTH_INPUT_PREFIX + device.getAddress() + "|" + deviceName;
        bluetoothMidiDevices.put(inputName, device);
        synchronized (names) {
          names.add(inputName);
        }
      }

      @Override
      public void onScanFailed(int errorCode) {
        if (!completed.compareAndSet(false, true)) return;
        scanner.stopScan(this);
        promise.reject("MIDI_BLUETOOTH_SCAN_FAILED", "A busca por dispositivos BLE MIDI falhou (" + errorCode + ").");
      }
    };

    try {
      List<ScanFilter> filters = Arrays.asList(
          new ScanFilter.Builder().setServiceUuid(BLE_MIDI_SERVICE).build()
      );
      ScanSettings settings = new ScanSettings.Builder()
          .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
          .build();
      scanner.startScan(filters, settings, callback);
      mainHandler.postDelayed(() -> {
        if (!completed.compareAndSet(false, true)) return;
        scanner.stopScan(callback);
        synchronized (names) {
          promise.resolve(Arguments.fromList(new ArrayList<>(names)));
        }
      }, 2500);
    } catch (SecurityException error) {
      if (completed.compareAndSet(false, true)) {
        promise.reject("MIDI_PERMISSION", "Permita Bluetooth para buscar controladores BLE MIDI.", error);
      }
    }
  }

  private void openInput(String inputName, Promise promise) {
    if (midiManager == null) {
      promise.reject("MIDI_UNAVAILABLE", "Este dispositivo não disponibiliza MIDI nativo.");
      return;
    }

    closeCurrentInput();
    if (inputName.startsWith(BLUETOOTH_INPUT_PREFIX)) {
      openBluetoothInput(inputName, promise);
      return;
    }

    for (MidiDeviceInfo info : availableDevices()) {
      MidiDeviceInfo.PortInfo[] ports = info.getPorts();
      String deviceName = info.getProperties().getString(MidiDeviceInfo.PROPERTY_NAME);
      if (deviceName == null || deviceName.trim().isEmpty()) {
        deviceName = "MIDI " + info.getId();
      }
      for (int portIndex = 0; portIndex < ports.length; portIndex++) {
        MidiDeviceInfo.PortInfo port = ports[portIndex];
        if (port.getType() != MidiDeviceInfo.PortInfo.TYPE_OUTPUT ||
            !inputKey(deviceName, port.getName(), portIndex).equals(inputName)) {
          continue;
        }
        final int selectedPort = portIndex;
        try {
          midiManager.openDevice(info, device -> {
            if (device == null) {
              promise.reject("MIDI_OPEN_FAILED", "Não foi possível abrir a entrada MIDI selecionada.");
              return;
            }
            connectDevice(device, selectedPort, promise);
          }, mainHandler);
        } catch (SecurityException error) {
          promise.reject("MIDI_PERMISSION", "Permita o acesso Bluetooth para conectar o controlador.", error);
        }
        return;
      }
    }
    promise.reject("MIDI_NOT_FOUND", "A entrada MIDI selecionada não está mais disponível.");
  }

  private void openBluetoothInput(String inputName, Promise promise) {
    String[] parts = inputName.split("\\|", 3);
    if (parts.length < 3) {
      promise.reject("MIDI_INVALID_DEVICE", "A identificação do controlador Bluetooth é inválida.");
      return;
    }
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    if (adapter == null) {
      promise.reject("MIDI_BLUETOOTH_UNAVAILABLE", "Este dispositivo não possui Bluetooth.");
      return;
    }
    try {
      BluetoothDevice device = bluetoothMidiDevices.get(inputName);
      if (device == null) device = adapter.getRemoteDevice(parts[1]);
      midiManager.openBluetoothDevice(device, midiDevice -> {
        if (midiDevice == null) {
          promise.reject("MIDI_BLUETOOTH_OPEN_FAILED", "Não foi possível abrir o dispositivo MIDI Bluetooth.");
          return;
        }
        MidiDeviceInfo.PortInfo[] ports = midiDevice.getInfo().getPorts();
        for (int portIndex = 0; portIndex < ports.length; portIndex++) {
          if (ports[portIndex].getType() == MidiDeviceInfo.PortInfo.TYPE_OUTPUT) {
            connectDevice(midiDevice, portIndex, promise);
            return;
          }
        }
        closeQuietly(midiDevice);
        promise.reject("MIDI_PORT_FAILED", "O Bluetooth conectado não oferece uma saída MIDI.");
      }, mainHandler);
    } catch (IllegalArgumentException error) {
      promise.reject("MIDI_INVALID_DEVICE", "O endereço Bluetooth do controlador é inválido.", error);
    } catch (SecurityException error) {
      promise.reject("MIDI_PERMISSION", "Permita o acesso Bluetooth para conectar o controlador.", error);
    }
  }

  private void connectDevice(MidiDevice device, int portIndex, Promise promise) {
    MidiOutputPort output = device.openOutputPort(portIndex);
    if (output == null) {
      closeQuietly(device);
      promise.reject("MIDI_PORT_FAILED", "A entrada MIDI não disponibilizou uma porta de saída.");
      return;
    }
    try {
      output.connect(new MidiReceiver() {
        private int runningStatus = -1;
        private int messageStatus = -1;
        private int expectedData;
        private int data1 = -1;

        @Override
        public synchronized void onSend(byte[] message, int offset, int count, long timestamp)
            throws IOException {
          for (int i = offset; i < offset + count; i++) {
            int value = message[i] & 0xFF;
            if (value >= 0xF8) continue;
            if ((value & 0x80) != 0) {
              if (value >= 0xF0) {
                runningStatus = -1;
                messageStatus = -1;
                continue;
              }
              runningStatus = value;
              messageStatus = value;
              expectedData = (value & 0xF0) == 0xC0 || (value & 0xF0) == 0xD0 ? 1 : 2;
              data1 = -1;
              continue;
            }
            if (messageStatus < 0 && runningStatus >= 0) {
              messageStatus = runningStatus;
              expectedData = (runningStatus & 0xF0) == 0xC0 || (runningStatus & 0xF0) == 0xD0 ? 1 : 2;
            }
            if (messageStatus < 0) continue;
            if (data1 < 0) {
              data1 = value;
            } else if (expectedData == 2) {
              int status = messageStatus;
              int note = data1;
              int velocity = value;
              data1 = -1;
              messageStatus = runningStatus;
              if ((status & 0xF0) == 0x90 && velocity > 0) {
                emitNote(note, velocity, status & 0x0F);
              }
            } else {
              data1 = -1;
              messageStatus = runningStatus;
            }
          }
        }
      });
      synchronized (this) {
        currentDevice = device;
        currentPort = output;
      }
      promise.resolve(null);
    } catch (Exception error) {
      closeQuietly(output);
      closeQuietly(device);
      promise.reject("MIDI_CONNECT_FAILED", "Não foi possível conectar à entrada MIDI.", error);
    }
  }

  private MidiDeviceInfo[] availableDevices() {
    if (midiManager == null) return new MidiDeviceInfo[0];
    return midiManager.getDevices();
  }

  private static String inputKey(String deviceName, String portName, int portIndex) {
    String label = portName == null || portName.trim().isEmpty()
        ? "Saída " + (portIndex + 1)
        : portName;
    return deviceName + " — " + label;
  }

  private void emitNote(int note, int velocity, int channel) {
    WritableMap payload = Arguments.createMap();
    payload.putInt("note", note);
    payload.putInt("velocity", velocity);
    payload.putInt("channel", channel);
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("midi-note", payload);
  }

  private synchronized void closeCurrentInput() {
    closeQuietly(currentPort);
    currentPort = null;
    closeQuietly(currentDevice);
    currentDevice = null;
  }

  private static void closeQuietly(Closeable closeable) {
    if (closeable == null) return;
    try {
      closeable.close();
    } catch (IOException ignored) {
      // Ignore close failure
    }
  }

  @Override
  public void invalidate() {
    closeCurrentInput();
    super.invalidate();
  }
}
