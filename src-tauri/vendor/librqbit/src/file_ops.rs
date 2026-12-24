use std::{
    marker::PhantomData,
    sync::atomic::{AtomicBool, AtomicU64, Ordering},
};

use anyhow::{Context, bail};
use buffers::{ByteBuf, ByteBufOwned};
use librqbit_core::{
    lengths::{ChunkInfo, ValidPieceIndex},
    torrent_metainfo::ValidatedTorrentMetaV1Info,
};
use peer_binary_protocol::{DoubleBufHelper, Piece};
use sha1w::{ISha1, Sha1};
use tracing::{debug, trace, warn};

use crate::{
    file_info::FileInfo,
    storage::TorrentStorage,
    type_aliases::{BF, FileInfos, PeerHandle},
};

#[derive(Debug, thiserror::Error)]
#[error("initial check paused")]
pub(crate) struct CheckPaused;

pub fn update_hash_from_file<Sha1: ISha1>(
    file_id: usize,
    file_info: &FileInfo,
    mut pos: u64,
    files: &dyn TorrentStorage,
    hash: &mut Sha1,
    buf: &mut [u8],
    mut bytes_to_read: usize,
) -> anyhow::Result<()> {
    let mut read = 0;
    while bytes_to_read > 0 {
        let chunk = std::cmp::min(buf.len(), bytes_to_read);
        if file_info.attrs.padding || files.is_known_zero_range(file_id, pos, chunk as u64) {
            buf[..chunk].fill(0);
        } else {
            files
                .pread_exact(file_id, pos, &mut buf[..chunk])
                .with_context(|| {
                    format!("failed reading chunk of size {chunk}, read so far {read}")
                })?;
        }
        bytes_to_read -= chunk;
        read += chunk;
        pos += chunk as u64;
        hash.update(&buf[..chunk]);
    }
    Ok(())
}

pub(crate) struct FileOps<'a> {
    torrent: &'a ValidatedTorrentMetaV1Info<ByteBufOwned>,
    files: &'a dyn TorrentStorage,
    file_infos: &'a FileInfos,
    phantom_data: PhantomData<Sha1>,
}

impl<'a> FileOps<'a> {
    pub fn new(
        torrent: &'a ValidatedTorrentMetaV1Info<ByteBufOwned>,
        files: &'a dyn TorrentStorage,
        file_infos: &'a FileInfos,
    ) -> Self {
        Self {
            torrent,
            files,
            file_infos,
            phantom_data: PhantomData,
        }
    }

    // Returns the bitvector with pieces we have.
    pub fn initial_check(
        &self,
        progress: &AtomicU64,
        pause_requested: &AtomicBool,
        allow_resume: bool,
    ) -> anyhow::Result<BF> {
        let mut have_pieces =
            BF::from_boxed_slice(vec![0u8; self.torrent.lengths().piece_bitfield_bytes()].into());
        progress.store(0, Ordering::Relaxed);
        let mut cached = None;
        if allow_resume {
            let bytes = self.torrent.lengths().piece_bitfield_bytes();
            if let Some(bits) = self.files.resume_bits(bytes).filter(|b| b.len() == bytes) {
                let saved = BF::from_boxed_slice(bits.into_boxed_slice());
                // Rehash both ends of the saved set. Any mismatch invalidates it all.
                let mut samples = saved.iter_ones();
                if let Some(first) = samples.next() {
                    let last = samples.next_back().unwrap_or(first);
                    let valid = |i: usize| self.torrent.lengths()
                        .validate_piece_index(i as u32)
                        .is_some_and(|id| matches!(self.check_piece(id), Ok(true)));
                    if valid(first) && (first == last || valid(last)) {
                        cached = Some(saved);
                    }
                }
            }
        }
        let mut broken_files = std::collections::HashSet::<usize>::new();
        let mut zero_hashes = std::collections::HashMap::<u32, [u8; 20]>::new();
        let mut regions = Vec::<(usize, u64, usize)>::new();
        let mut file_index = 0;
        let mut file_offset = 0;
        let mut read_buffer = vec![0u8; 65536];

        for piece_info in self.torrent.lengths().iter_piece_infos() {
            if pause_requested.load(Ordering::Relaxed) {
                if cached.as_ref().is_none_or(|old| have_pieces.count_ones() > old.count_ones()) {
                    self.files.checkpoint(have_pieces.as_raw_slice());
                }
                bail!(CheckPaused);
            }

            regions.clear();
            let mut remaining = piece_info.len as usize;
            while remaining > 0 {
                let file = self
                    .file_infos
                    .get(file_index)
                    .context("broken torrent metadata")?;
                let length = (file.len - file_offset).min(remaining as u64) as usize;
                if length == 0 {
                    file_index += 1;
                    file_offset = 0;
                    continue;
                }
                regions.push((file_index, file_offset, length));
                file_offset += length as u64;
                remaining -= length;
            }
            progress.fetch_add(piece_info.len as u64, Ordering::Relaxed);
            let index = piece_info.piece_index.get() as usize;
            if cached.as_ref().is_some_and(|bits| bits[index]) {
                have_pieces.set(index, true);
                continue;
            }
            if regions
                .iter()
                .any(|(index, _, _)| broken_files.contains(index))
            {
                continue;
            }
            let all_zero = regions.iter().all(|(index, offset, length)| {
                self.file_infos[*index].attrs.padding
                    || self
                        .files
                        .is_known_zero_range(*index, *offset, *length as u64)
            });
            let piece_hash = if all_zero {
                *zero_hashes.entry(piece_info.len).or_insert_with(|| {
                    let mut hash = Sha1::new();
                    let zeroes = [0u8; 65536];
                    let mut left = piece_info.len as usize;
                    while left > 0 {
                        let count = left.min(zeroes.len());
                        hash.update(&zeroes[..count]);
                        left -= count;
                    }
                    hash.finish()
                })
            } else {
                let mut hash = Sha1::new();
                let mut failed = false;
                for &(index, offset, length) in &regions {
                    if let Err(err) = update_hash_from_file(
                        index,
                        &self.file_infos[index],
                        offset,
                        self.files,
                        &mut hash,
                        &mut read_buffer,
                        length,
                    ) {
                        debug!(index, error=?err, "initial check could not read file");
                        broken_files.insert(index);
                        failed = true;
                    }
                }
                if failed {
                    continue;
                }
                hash.finish()
            };

            if self
                .torrent
                .info()
                .compare_hash(piece_info.piece_index.get(), piece_hash)
                .context("bug: either torrent info broken or we have a bug - piece index invalid")?
            {
                have_pieces.set(piece_info.piece_index.get() as usize, true);
            }
        }

        self.files.checkpoint(have_pieces.as_raw_slice());
        Ok(have_pieces)
    }

    pub fn check_piece(&self, piece_index: ValidPieceIndex) -> anyhow::Result<bool> {
        if cfg!(feature = "_disable_disk_write_net_benchmark") {
            return Ok(true);
        }

        let mut h = Sha1::new();
        let piece_length = self.torrent.lengths().piece_length(piece_index);
        let mut absolute_offset = self.torrent.lengths().piece_offset(piece_index);
        let mut buf = vec![0u8; std::cmp::min(65536, piece_length as usize)];

        let mut piece_remaining_bytes = piece_length as usize;

        for (file_idx, fi) in self.file_infos.iter().enumerate() {
            let file_len = fi.len;
            if absolute_offset > file_len {
                absolute_offset -= file_len;
                continue;
            }
            let file_remaining_len = file_len - absolute_offset;

            let to_read_in_file: usize =
                std::cmp::min(file_remaining_len, piece_remaining_bytes as u64).try_into()?;
            trace!(
                "piece={}, file_idx={}, seeking to {}",
                piece_index, file_idx, absolute_offset,
            );
            update_hash_from_file(
                file_idx,
                fi,
                absolute_offset,
                self.files,
                &mut h,
                &mut buf,
                to_read_in_file,
            )
            .with_context(|| {
                format!(
                    "error reading {to_read_in_file} bytes, file_id: {file_idx} (\"{:?}\")",
                    fi.relative_filename
                )
            })?;

            piece_remaining_bytes -= to_read_in_file;

            if piece_remaining_bytes == 0 {
                break;
            }

            absolute_offset = 0;
        }

        match self
            .torrent
            .info()
            .compare_hash(piece_index.get(), h.finish())
        {
            Some(true) => {
                trace!("piece={} hash matches", piece_index);
                Ok(true)
            }
            Some(false) => {
                let piece_length = self.torrent.lengths().piece_length(piece_index);
                let absolute_offset = self.torrent.lengths().piece_offset(piece_index);
                warn!(
                    piece_length,
                    absolute_offset, "the piece={} hash does not match", piece_index
                );
                Ok(false)
            }
            None => {
                // this is probably a bug?
                warn!("compare_hash() did not find the piece");
                anyhow::bail!("compare_hash() did not find the piece");
            }
        }
    }

    pub fn read_chunk(
        &self,
        who_sent: PeerHandle,
        chunk_info: &ChunkInfo,
        result_buf: &mut [u8],
    ) -> anyhow::Result<()> {
        if result_buf.len() < chunk_info.size as usize {
            anyhow::bail!("read_chunk(): not enough capacity in the provided buffer")
        }
        let mut absolute_offset = self.torrent.lengths().chunk_absolute_offset(chunk_info);
        let mut buf = result_buf;

        for (file_idx, file_info) in self.file_infos.iter().enumerate() {
            let file_len = file_info.len;
            if absolute_offset > file_len {
                absolute_offset -= file_len;
                continue;
            }
            let file_remaining_len = file_len - absolute_offset;
            let to_read_in_file = std::cmp::min(file_remaining_len, buf.len() as u64).try_into()?;

            trace!(
                "piece={}, handle={}, file_idx={}, seeking to {}. To read chunk: {:?}",
                chunk_info.piece_index, who_sent, file_idx, absolute_offset, &chunk_info
            );
            if file_info.attrs.padding {
                buf[..to_read_in_file].fill(0);
            } else {
                self.files
                    .pread_exact(file_idx, absolute_offset, &mut buf[..to_read_in_file])
                    .with_context(|| {
                        format!("error reading {file_idx} bytes, file_id: {to_read_in_file}")
                    })?;
            }

            buf = &mut buf[to_read_in_file..];

            if buf.is_empty() {
                break;
            }

            absolute_offset = 0;
        }

        Ok(())
    }

    pub fn write_chunk(
        &self,
        who_sent: PeerHandle,
        data: &Piece<ByteBuf<'a>>,
        chunk_info: &ChunkInfo,
    ) -> anyhow::Result<()> {
        let mut absolute_offset = self.torrent.lengths().chunk_absolute_offset(chunk_info);
        let mut data = DoubleBufHelper::new(data.data().0, data.data().1);

        for (file_idx, file_info) in self.file_infos.iter().enumerate() {
            let file_len = file_info.len;
            if absolute_offset > file_len {
                absolute_offset -= file_len;
                continue;
            }

            let remaining_len = file_len - absolute_offset;
            let to_write = std::cmp::min(data.len() as u64, remaining_len).try_into()?;

            trace!(
                "piece={}, chunk={:?}, handle={}, begin={}, file={}, writing {} bytes at {}",
                chunk_info.piece_index,
                chunk_info,
                who_sent,
                chunk_info.offset,
                file_idx,
                to_write,
                absolute_offset
            );
            let slices = data.as_ioslices(to_write);
            debug_assert_eq!(slices[0].len() + slices[1].len(), to_write);
            if !file_info.attrs.padding {
                let written = self
                    .files
                    .pwrite_all_vectored(file_idx, absolute_offset, slices)
                    .with_context(|| {
                        format!(
                            "error writing to file {file_idx} (\"{:?}\")",
                            file_info.relative_filename
                        )
                    })?;
                debug_assert_eq!(written, to_write);
            }
            data.advance(to_write);
            if data.is_empty() {
                break;
            }

            absolute_offset = 0;
        }

        Ok(())
    }
}
