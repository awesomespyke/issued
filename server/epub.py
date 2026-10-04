"""EPUB parsing helpers."""

from pathlib import Path
from xml.etree import ElementTree as ET
import zipfile


DC_NS = "http://purl.org/dc/elements/1.1/"
OPF_NS = "http://www.idpf.org/2007/opf"
CONTAINER_NS = "urn:oasis:names:tc:opendocument:xmlns:container"


def get_epub_package(epub):
    container = ET.fromstring(epub.read("META-INF/container.xml"))
    rootfile = container.find(f".//{{{CONTAINER_NS}}}rootfile")

    if rootfile is None:
        return None, None

    opf_path = rootfile.attrib.get("full-path")
    if not opf_path:
        return None, None

    return opf_path, ET.fromstring(epub.read(opf_path))


def read_epub_metadata(path):
    try:
        with zipfile.ZipFile(path) as epub:
            opf_path, package = get_epub_package(epub)

            if package is None:
                return {}

            metadata = package.find(f"{{{OPF_NS}}}metadata")
            if metadata is None:
                return {}

            def dc_text(name):
                element = metadata.find(f"{{{DC_NS}}}{name}")
                if element is None or not element.text:
                    return None
                return element.text.strip()

            contributors = []

            for tag in ("creator", "contributor"):
                for element in metadata.findall(f"{{{DC_NS}}}{tag}"):
                    if not element.text:
                        continue

                    role = (
                        element.attrib.get(f"{{{OPF_NS}}}role")
                        or element.attrib.get("role")
                    )

                    contributors.append({
                        "name": element.text.strip(),
                        "role": role,
                    })

            identifiers = [
                element.text.strip()
                for element in metadata.findall(f"{{{DC_NS}}}identifier")
                if element.text and element.text.strip()
            ]

            series = None
            series_index = None

            for element in metadata.findall(f"{{{OPF_NS}}}meta"):
                name = element.attrib.get("name")
                content = element.attrib.get("content")

                if name == "calibre:series":
                    series = content
                elif name == "calibre:series_index":
                    series_index = content

            return {
                "title": dc_text("title"),
                "contributors": contributors,
                "series": series,
                "series_index": series_index,
                "publisher": dc_text("publisher"),
                "date": dc_text("date"),
                "language": dc_text("language"),
                "identifiers": identifiers,
            }

    except (zipfile.BadZipFile, KeyError, ET.ParseError, OSError):
        return {}


def read_epub_cover(path):
    try:
        with zipfile.ZipFile(path) as epub:
            opf_path, package = get_epub_package(epub)

            if package is None:
                return None

            metadata = package.find(f"{{{OPF_NS}}}metadata")
            manifest = package.find(f"{{{OPF_NS}}}manifest")

            if metadata is None or manifest is None:
                return None

            cover_id = None

            for element in metadata.findall(f"{{{OPF_NS}}}meta"):
                if element.attrib.get("name") == "cover":
                    cover_id = element.attrib.get("content")
                    break

            if not cover_id:
                return None

            cover_item = None

            for item in manifest.findall(f"{{{OPF_NS}}}item"):
                if item.attrib.get("id") == cover_id:
                    cover_item = item
                    break

            if cover_item is None:
                return None

            href = cover_item.attrib.get("href")
            if not href:
                return None

            cover_path = (Path(opf_path).parent / href).as_posix()
            data = epub.read(cover_path)

            media_type = cover_item.attrib.get(
                "media-type",
                "application/octet-stream",
            )

            return data, media_type

    except (zipfile.BadZipFile, KeyError, ET.ParseError, OSError):
        return None
