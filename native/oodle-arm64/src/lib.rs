use std::ffi::{c_int, c_void};

#[no_mangle]
pub unsafe extern "C" fn OodleLZ_Decompress(
    src_buf: *const u8,
    src_len: isize,
    dst_buf: *mut u8,
    dst_len: isize,
    _fuzz_safe: c_int,
    _check_crc: c_int,
    _verbosity: c_int,
    _dec_buf_base: *mut c_void,
    _dec_buf_size: isize,
    _fp_callback: *mut c_void,
    _callback_user_data: *mut c_void,
    _decoder_memory: *mut c_void,
    _decoder_memory_size: isize,
    _thread_phase: c_int,
) -> isize {
    if src_buf.is_null() || dst_buf.is_null() || src_len <= 0 || dst_len <= 0 {
        return -1;
    }
    let src = std::slice::from_raw_parts(src_buf, src_len as usize);
    let dst = std::slice::from_raw_parts_mut(dst_buf, dst_len as usize);
    let mut ext = oozextract::Extractor::new();
    match ext.read_from_slice(src, dst) {
        Ok(written) => written as isize,
        Err(_) => -1,
    }
}
