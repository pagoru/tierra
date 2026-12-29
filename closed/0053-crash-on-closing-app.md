---
id: "0053"
type: bug
status: done
priority: p2
area: app
summary: crash on closing app
assignee: ""
resolution: "PR #31"
created: 2026-12-29
---

## Description

PID: 42374 (WebKitWebProces)
           UID: 1000 (pagoru)
           GID: 1000 (pagoru)
        Signal: 11 (SEGV)
     Timestamp: Tue 2026-12-29 03:52:52 CET (23s ago)
  Command Line: ././/lib/x86_64-linux-gnu/webkit2gtk-4.1/WebKitWebProcess 4 47
    Executable: /home/pagoru/.local/deno-tmp/.mount_TierraPheAJg/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/WebKitWebProcess
 Control Group: /user.slice/user-1000.slice/user@1000.service/app.slice/app-tierra@3f9c8c157a584814a69455a3315d5fa7.service
          Unit: user@1000.service
     User Unit: app-tierra@3f9c8c157a584814a69455a3315d5fa7.service
         Slice: user-1000.slice
     Owner UID: 1000 (pagoru)
       Boot ID: 836917be72d04ab2b47a5e318cf73da4
    Machine ID: 8375bd4d936c4483be29953504c8c3b4
      Hostname: fedora
       Storage: /var/lib/systemd/coredump/core.WebKitWebProces.1000.836917be72d04ab2b47a5e318cf73da4.42374.1798512772000000.zst (present)
  Size on Disk: 34.1M
       Message: Process 42374 (WebKitWebProces) of user 1000 dumped core.
                
                Module libGLESv2.so.2 from rpm libglvnd-1.7.0-9.fc44.x86_64
                Module libtinfo.so.6 from rpm ncurses-6.6-1.fc44.x86_64
                Module libpciaccess.so.0 from rpm libpciaccess-0.16-17.fc44.x86_64
                Module libedit.so.0 from rpm libedit-3.1-59.20260512cvs.fc44.x86_64
                Module libdrm_intel.so.1 from rpm libdrm-2.4.134-1.fc44.x86_64
                Module libdrm_amdgpu.so.1 from rpm libdrm-2.4.134-1.fc44.x86_64
                Module libxshmfence.so.1 from rpm libxshmfence-1.3.2-8.fc44.x86_64
                Module libxcb-sync.so.1 from rpm libxcb-1.17.0-7.fc44.x86_64
                Module libsensors.so.4 from rpm lm_sensors-3.6.0-24.fc44.x86_64
                Module libSPIRV-Tools.so from rpm spirv-tools-2026.1-1.fc44.x86_64
                Module libxcb-xfixes.so.0 from rpm libxcb-1.17.0-7.fc44.x86_64
                Module libxcb-randr.so.0 from rpm libxcb-1.17.0-7.fc44.x86_64
                Module libgallium-26.2.6.so from rpm mesa-26.2.6-1.fc44.x86_64
                Module libEGL_mesa.so.0 from rpm mesa-26.2.6-1.fc44.x86_64
                Module libxcb-present.so.0 from rpm libxcb-1.17.0-7.fc44.x86_64
                Module libxcb-dri3.so.0 from rpm libxcb-1.17.0-7.fc44.x86_64
                Module libcom_err.so.2 from rpm e2fsprogs-1.47.3-4.fc44.x86_64
                Module libudev.so.1 from deb systemd-255.4-1ubuntu8.19.amd64
                Module libGLdispatch.so.0 from rpm libglvnd-1.7.0-9.fc44.x86_64
                Module libGLX.so.0 from rpm libglvnd-1.7.0-9.fc44.x86_64
                Module libX11-xcb.so.1 from rpm libX11-1.8.13-3.fc44.x86_64
                Module libEGL.so.1 from rpm libglvnd-1.7.0-9.fc44.x86_64
                Module libGL.so.1 from rpm libglvnd-1.7.0-9.fc44.x86_64
                Module libzstd.so.1 from deb libzstd-1.5.5+dfsg2-2build1.1.amd64
                Module libxcb.so.1 from rpm libxcb-1.17.0-7.fc44.x86_64
                Module libfribidi.so.0 from rpm fribidi-1.0.16-4.fc44.x86_64
                Module libbz2.so.1 from rpm bzip2-1.0.8-23.fc44.x86_64
                Module libdrm.so.2 from rpm libdrm-2.4.134-1.fc44.x86_64
                Module libgbm.so.1 from rpm mesa-26.2.6-1.fc44.x86_64
                Module libwayland-client.so.0 from rpm wayland-1.26.0-1.fc44.x86_64
                Module libX11.so.6 from rpm libX11-1.8.13-3.fc44.x86_64
                Module libgpg-error.so.0 from rpm libgpg-error-1.58-2.fc44.x86_64
                Module libsystemd.so.0 from deb systemd-255.4-1ubuntu8.19.amd64
                Module libatomic.so.1 from deb gcc-14-14.2.0-4ubuntu2~24.04.1.amd64
                Module libz.so.1 from rpm zlib-ng-2.3.3-3.fc44.x86_64
                Module libharfbuzz.so.0 from rpm harfbuzz-14.1.0-2.fc44.x86_64
                Module libexpat.so.1 from rpm expat-2.9.0-1.fc44.x86_64
                Module libfontconfig.so.1 from rpm fontconfig-2.17.0-4.fc44.x86_64
                Module libfreetype.so.6 from rpm freetype-2.14.3-1.fc44.x86_64
                Stack trace of thread 42416:
                #0  0x00007fe2c99a0c55 n/a (libnvidia-eglcore.so.620.70.06 + 0x7a0c55)
                #1  0x00007fe3525158ba n/a (libwebkit2gtk-4.1.so.0 + 0x3d158ba)
                #2  0x00007fe3524c8343 n/a (libwebkit2gtk-4.1.so.0 + 0x3cc8343)
                #3  0x00007fe3524d3543 n/a (libwebkit2gtk-4.1.so.0 + 0x3cd3543)
                #4  0x00007fe3524bc129 n/a (libwebkit2gtk-4.1.so.0 + 0x3cbc129)
                #5  0x00007fe3524bc302 n/a (libwebkit2gtk-4.1.so.0 + 0x3cbc302)
                #6  0x00007fe351be4cd8 n/a (libwebkit2gtk-4.1.so.0 + 0x33e4cd8)
                #7  0x00007fe3488232ef __call_tls_dtors (libc.so.6 + 0x1c2ef)
                #8  0x00007fe348879a75 start_thread (libc.so.6 + 0x72a75)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42394:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48384:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42487:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48383:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42374:
                #0  0x00007fe34887690f __futex_lock_pi64 (libc.so.6 + 0x6f90f)
                #1  0x00007fe34887cf51 __pthread_mutex_lock_full (libc.so.6 + 0x75f51)
                #2  0x00007fe2e859a225 n/a (libnvidia-glsi.so.620.70.06 + 0x40225)
                #3  0x00007fe2e85a775e _nv004glsi (libnvidia-glsi.so.620.70.06 + 0x4d75e)
                #4  0x00007fe2c9b80521 n/a (libnvidia-eglcore.so.620.70.06 + 0x980521)
                #5  0x00007fe2c9b970d9 n/a (libnvidia-eglcore.so.620.70.06 + 0x9970d9)
                #6  0x00007fe346f64716 n/a (libEGL_nvidia.so.0 + 0x91716)
                #7  0x00007fe346f64957 n/a (libEGL_nvidia.so.0 + 0x91957)
                #8  0x00007fe346f13cae n/a (libEGL_nvidia.so.0 + 0x40cae)
                #9  0x00007fe346f13f03 n/a (libEGL_nvidia.so.0 + 0x40f03)
                #10 0x00007fe346f13f29 n/a (libEGL_nvidia.so.0 + 0x40f29)
                #11 0x00007fe346f0c91e n/a (libEGL_nvidia.so.0 + 0x3991e)
                #12 0x00007fe346f0c995 n/a (libEGL_nvidia.so.0 + 0x39995)
                #13 0x00007fe346f0cb2a n/a (libEGL_nvidia.so.0 + 0x39b2a)
                #14 0x00007fe346f70648 n/a (libEGL_nvidia.so.0 + 0x9d648)
                #15 0x00007fe346f6e153 n/a (libEGL_nvidia.so.0 + 0x9b153)
                #16 0x00007fe346f70095 n/a (libEGL_nvidia.so.0 + 0x9d095)
                #17 0x00007fe3488236b1 __run_exit_handlers (libc.so.6 + 0x1c6b1)
                #18 0x00007fe34882378e exit (libc.so.6 + 0x1c78e)
                #19 0x00007fe34880a688 __libc_start_call_main (libc.so.6 + 0x3688)
                #20 0x00007fe34880a798 __libc_start_main@@GLIBC_2.34 (libc.so.6 + 0x3798)
                #21 0x0000557b0718b085 n/a (WebKitWebProcess + 0x1085)
                
                Stack trace of thread 42391:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42392:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48930:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe34cd60ebd _ZN3WTF15ThreadCondition9timedWaitERNS_5MutexENS_8WallTimeE (libjavascriptcoregtk-4.1.so.0 + 0x1960ebd)
                #5  0x00007fe34cc8f582 _ZN3WTF10ParkingLot21parkConditionallyImplEPKvRKNS_12ScopedLambdaIFbvEEERKNS3_IFvvEEERKNS_24TimeWithDynamicClockTypeE (libjavascriptcoregtk-4.1.so.0 + 0x188f582)
                #6  0x00007fe34bf6b1c4 n/a (libjavascriptcoregtk-4.1.so.0 + 0xb6b1c4)
                #7  0x00007fe34cc60b2e n/a (libjavascriptcoregtk-4.1.so.0 + 0x1860b2e)
                #8  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #9  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #10 0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #11 0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42403:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34d50bb4e n/a (libglib-2.0.so.0 + 0xbcb4e)
                #5  0x00007fe34d4acff7 g_main_loop_run (libglib-2.0.so.0 + 0x5dff7)
                #6  0x00007fe34e29b6c2 n/a (libgio-2.0.so.0 + 0x11a6c2)
                #7  0x00007fe34d4db0e2 n/a (libglib-2.0.so.0 + 0x8c0e2)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42415:
                #0  0x00007fe34887690f __futex_lock_pi64 (libc.so.6 + 0x6f90f)
                #1  0x00007fe34887cf51 __pthread_mutex_lock_full (libc.so.6 + 0x75f51)
                #2  0x00007fe2e859a225 n/a (libnvidia-glsi.so.620.70.06 + 0x40225)
                #3  0x00007fe2e85a775e _nv004glsi (libnvidia-glsi.so.620.70.06 + 0x4d75e)
                #4  0x00007fe2c9b80521 n/a (libnvidia-eglcore.so.620.70.06 + 0x980521)
                #5  0x00007fe2c990b511 n/a (libnvidia-eglcore.so.620.70.06 + 0x70b511)
                #6  0x00007fe3525031e5 n/a (libwebkit2gtk-4.1.so.0 + 0x3d031e5)
                #7  0x00007fe352514c92 n/a (libwebkit2gtk-4.1.so.0 + 0x3d14c92)
                #8  0x00007fe352516ce1 n/a (libwebkit2gtk-4.1.so.0 + 0x3d16ce1)
                #9  0x00007fe3524c8343 n/a (libwebkit2gtk-4.1.so.0 + 0x3cc8343)
                #10 0x00007fe3524d3543 n/a (libwebkit2gtk-4.1.so.0 + 0x3cd3543)
                #11 0x00007fe3524bc129 n/a (libwebkit2gtk-4.1.so.0 + 0x3cbc129)
                #12 0x00007fe3524bc302 n/a (libwebkit2gtk-4.1.so.0 + 0x3cbc302)
                #13 0x00007fe351be4cd8 n/a (libwebkit2gtk-4.1.so.0 + 0x33e4cd8)
                #14 0x00007fe3488232ef __call_tls_dtors (libc.so.6 + 0x1c2ef)
                #15 0x00007fe348879a75 start_thread (libc.so.6 + 0x72a75)
                #16 0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42393:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48387:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42399:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48390:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 49054:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42401:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34d50bb4e n/a (libglib-2.0.so.0 + 0xbcb4e)
                #5  0x00007fe34d4abad3 g_main_context_iteration (libglib-2.0.so.0 + 0x5cad3)
                #6  0x00007fe34d4abb29 n/a (libglib-2.0.so.0 + 0x5cb29)
                #7  0x00007fe34d4db0e2 n/a (libglib-2.0.so.0 + 0x8c0e2)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 43065:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42414:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876594 __syscall_cancel (libc.so.6 + 0x6f594)
                #3  0x00007fe3488efe3e __poll (libc.so.6 + 0xe8e3e)
                #4  0x00007fe34cd5ac5b n/a (libjavascriptcoregtk-4.1.so.0 + 0x195ac5b)
                #5  0x00007fe34cd5b075 _ZN3WTF7RunLoop3runEv (libjavascriptcoregtk-4.1.so.0 + 0x195b075)
                #6  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #7  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48933:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe34cd60ebd _ZN3WTF15ThreadCondition9timedWaitERNS_5MutexENS_8WallTimeE (libjavascriptcoregtk-4.1.so.0 + 0x1960ebd)
                #5  0x00007fe34cc8f582 _ZN3WTF10ParkingLot21parkConditionallyImplEPKvRKNS_12ScopedLambdaIFbvEEERKNS3_IFvvEEERKNS_24TimeWithDynamicClockTypeE (libjavascriptcoregtk-4.1.so.0 + 0x188f582)
                #6  0x00007fe34bf6b1c4 n/a (libjavascriptcoregtk-4.1.so.0 + 0xb6b1c4)
                #7  0x00007fe34cc60b2e n/a (libjavascriptcoregtk-4.1.so.0 + 0x1860b2e)
                #8  0x00007fe34ccf1b73 n/a (libjavascriptcoregtk-4.1.so.0 + 0x18f1b73)
                #9  0x00007fe34cd6066d n/a (libjavascriptcoregtk-4.1.so.0 + 0x196066d)
                #10 0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #11 0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48385:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48386:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48388:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48389:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe2c9b7f730 n/a (libnvidia-eglcore.so.620.70.06 + 0x97f730)
                #5  0x00007fe2c9a41d41 n/a (libnvidia-eglcore.so.620.70.06 + 0x841d41)
                #6  0x00007fe2c9a42a10 n/a (libnvidia-eglcore.so.620.70.06 + 0x842a10)
                #7  0x00007fe2c9b8304a n/a (libnvidia-eglcore.so.620.70.06 + 0x98304a)
                #8  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #9  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 48925:
                #0  0x00007fe348882352 __syscall_cancel_arch (libc.so.6 + 0x7b352)
                #1  0x00007fe34887654c __internal_syscall_cancel (libc.so.6 + 0x6f54c)
                #2  0x00007fe348876897 __GI___futex_abstimed_wait_cancelable64 (libc.so.6 + 0x6f897)
                #3  0x00007fe348879302 pthread_cond_timedwait@@GLIBC_2.3.2 (libc.so.6 + 0x72302)
                #4  0x00007fe34cdae6e6 n/a (libjavascriptcoregtk-4.1.so.0 + 0x19ae6e6)
                #5  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #6  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                
                Stack trace of thread 42400:
                #0  0x00007fe3488fb3bd syscall (libc.so.6 + 0xf43bd)
                #1  0x00007fe34d5057ad g_cond_wait (libglib-2.0.so.0 + 0xb67ad)
                #2  0x00007fe34d47658b n/a (libglib-2.0.so.0 + 0x2758b)
                #3  0x00007fe34d4dbec3 n/a (libglib-2.0.so.0 + 0x8cec3)
                #4  0x00007fe34d4db0e2 n/a (libglib-2.0.so.0 + 0x8c0e2)
                #5  0x00007fe348879c42 start_thread (libc.so.6 + 0x72c42)
                #6  0x00007fe3488fd5ac __clone3 (libc.so.6 + 0xf65ac)
                ELF object binary architecture: AMD x86-64

## Steps to reproduce

n/a

## Expected

n/a

## Actual

n/a

## Environment

- Version / commit: f18c94d
- OS and version: Fedora Linux 44 (KDE Plasma Desktop Edition)
- Tool versions: n/a
- Tab: Projects

## Acceptance criteria

- [ ] Works as described, with tests.
- [ ] Docs updated.

## Notes

n/a
